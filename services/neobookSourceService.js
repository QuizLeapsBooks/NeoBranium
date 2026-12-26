/**
 * services/neobookSourceService.js
 *
 * Implements source processing for NeoBook:
 * - SSRF-protected safe website fetching & text extraction
 * - YouTube transcript & caption extraction (with strict no-hallucination policy)
 * - PDF text extraction with page numbers
 * - Text input sanitization
 * - Text chunking with page/timestamp metadata for RAG retrieval
 */

import dns from 'dns';
import net from 'net';
import { Agent as UndiciAgent, buildConnector } from 'undici';
import { PDFParse } from 'pdf-parse';
import { NEOBOOK_CONFIG } from './neobookConfig.js';
import { fetchWithRetry } from '../utils/backendRequestProtection.js';

// Maximum response body size for website fetching (4× text budget = generous HTML headroom)
const MAX_FETCH_BODY_BYTES = NEOBOOK_CONFIG.MAX_TEXT_SOURCE_CHARS * 4;

// ── SSRF & Network Protection ──────────────────────────────────────────────────

/**
 * Checks if an IPv4 address is in a private, loopback, or reserved range.
 * @param {string} ip
 * @returns {boolean}
 */
export function isPrivateIpv4(ip) {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some(isNaN)) return true;

  const [a, b, c, d] = parts;

  // 0.0.0.0/8 (Current network)
  if (a === 0) return true;

  // 10.0.0.0/8 (Private)
  if (a === 10) return true;

  // 100.64.0.0/10 (Shared address space / Carrier-grade NAT)
  if (a === 100 && b >= 64 && b <= 127) return true;

  // 127.0.0.0/8 (Loopback)
  if (a === 127) return true;

  // 169.254.0.0/16 (Link-local, AWS/GCP/Azure metadata 169.254.169.254)
  if (a === 169 && b === 254) return true;

  // 172.16.0.0/12 (Private: 172.16.0.0 - 172.31.255.255)
  if (a === 172 && b >= 16 && b <= 31) return true;

  // 192.0.0.0/24 (IETF Protocol Assignments)
  if (a === 192 && b === 0 && c === 0) return true;

  // 192.0.2.0/24 (TEST-NET-1)
  if (a === 192 && b === 0 && c === 2) return true;

  // 192.168.0.0/16 (Private)
  if (a === 192 && b === 168) return true;

  // 198.18.0.0/15 (Network benchmark tests)
  if (a === 198 && (b === 18 || b === 19)) return true;

  // 198.51.100.0/24 (TEST-NET-2)
  if (a === 198 && b === 51 && c === 100) return true;

  // 203.0.113.0/24 (TEST-NET-3)
  if (a === 203 && b === 0 && c === 113) return true;

  // 224.0.0.0/4 (Multicast: 224.0.0.0 - 239.255.255.255)
  if (a >= 224 && a <= 239) return true;

  // 240.0.0.0/4 (Reserved for future use: 240.0.0.0 - 255.255.255.254)
  if (a >= 240) return true;

  // 255.255.255.255 (Broadcast)
  if (a === 255 && b === 255 && c === 255 && d === 255) return true;

  return false;
}

/**
 * Checks if an IPv6 address is private, loopback, or reserved.
 * @param {string} ip
 * @returns {boolean}
 */
export function isPrivateIpv6(ip) {
  const norm = ip.toLowerCase();

  // Loopback ::1
  if (norm === '::1' || norm === '0:0:0:0:0:0:0:1') return true;

  // Unspecified ::
  if (norm === '::' || norm === '0:0:0:0:0:0:0:0') return true;

  // Unique local addresses fc00::/7 (fc00... or fd00...)
  if (norm.startsWith('fc') || norm.startsWith('fd')) return true;

  // Link-local unicast fe80::/10
  if (norm.startsWith('fe80:')) return true;

  // Multicast ff00::/8
  if (norm.startsWith('ff')) return true;

  // Documentation 2001:db8::/32
  if (norm.startsWith('2001:db8:') || norm.startsWith('2001:0db8:')) return true;

  // Discard prefix 100::/64
  if (norm.startsWith('100::')) return true;

  // IPv4-embedded in IPv6 in dot-decimal form (e.g. ::ffff:192.168.1.1, ::127.0.0.1, 0:0:0:0:0:ffff:10.0.0.1)
  if (norm.includes('.')) {
    const lastColon = norm.lastIndexOf(':');
    const ipv4Part = lastColon !== -1 ? norm.slice(lastColon + 1) : norm;
    return isPrivateIpv4(ipv4Part);
  }

  // IPv4-mapped or translated in hex form (e.g. ::ffff:c0a8:0101, 0:0:0:0:0:ffff:c0a8:0101)
  if (norm.includes(':ffff:')) {
    const after = norm.slice(norm.indexOf(':ffff:') + 6);
    const hexGroups = after.split(':');
    if (hexGroups.length === 2) {
      const hi = parseInt(hexGroups[0], 16);
      const lo = parseInt(hexGroups[1], 16);
      if (!isNaN(hi) && !isNaN(lo)) {
        const dotDecimal = `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
        return isPrivateIpv4(dotDecimal);
      }
    }
  }

  // IPv4-compatible in hex form (e.g. ::c0a8:0101)
  if (norm.startsWith('::') && !norm.slice(2).includes('::')) {
    const hexGroups = norm.slice(2).split(':');
    if (hexGroups.length === 2) {
      const hi = parseInt(hexGroups[0], 16);
      const lo = parseInt(hexGroups[1], 16);
      if (!isNaN(hi) && !isNaN(lo)) {
        const dotDecimal = `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
        return isPrivateIpv4(dotDecimal);
      }
    }
  }

  return false;
}

/**
 * Validates that an IP address is public and safe to access.
 * @param {string} ip
 * @param {number} family
 * @returns {boolean}
 */
export function isPrivateOrRestrictedIp(ip, family) {
  if (family === 4 || ip.includes('.')) {
    return isPrivateIpv4(ip);
  }
  return isPrivateIpv6(ip);
}

/**
 * Validates a target URL against SSRF threats.
 * Resolves DNS to check all candidate IPs before fetching.
 * Returns the parsed URL together with the first validated IP so the caller
 * can pin its HTTP connection to that exact address, eliminating the
 * DNS Time-of-Check / Time-of-Use (TOCTOU) window.
 *
 * @param {string} rawUrl
 * @returns {Promise<{ parsed: URL, address: string, family: number }>}
 */
export async function validateSafeUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
    throw new Error('A valid website URL is required.');
  }

  let parsed;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('Invalid URL format.');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only HTTP and HTTPS URLs are supported.');
  }

  const hostname = parsed.hostname.toLowerCase();

  // Reject local and internal hostnames directly
  if (
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal') ||
    hostname.endsWith('.onion') ||
    hostname === '0.0.0.0'
  ) {
    throw new Error('Access to local, internal, or private hostnames is forbidden.');
  }

  // Strip IPv6 brackets if present (e.g. [::1] -> ::1)
  let cleanHost = hostname;
  if (cleanHost.startsWith('[') && cleanHost.endsWith(']')) {
    cleanHost = cleanHost.slice(1, -1);
  }

  // If host is an IP literal, validate directly without secondary DNS
  let addresses;
  const ipVersion = net.isIP(cleanHost);
  if (ipVersion !== 0) {
    if (isPrivateOrRestrictedIp(cleanHost, ipVersion)) {
      throw new Error(`Access to private or restricted network address (${cleanHost}) is forbidden.`);
    }
    addresses = [{ address: cleanHost, family: ipVersion }];
  } else {
    // Resolve hostname via DNS to prevent DNS rebinding & check IP ranges
    try {
      addresses = await dns.promises.lookup(cleanHost, { all: true });
    } catch (err) {
      throw new Error(`Could not resolve domain name: ${hostname}`);
    }
  }

  if (!addresses || addresses.length === 0) {
    throw new Error(`No IP addresses found for domain: ${hostname}`);
  }

  // All addresses must be public; mixed public/private answers fail safely.
  let firstPublic = null;
  for (const { address, family } of addresses) {
    if (isPrivateOrRestrictedIp(address, family)) {
      throw new Error(`Access to private or restricted network address (${address}) is forbidden.`);
    }
    if (!firstPublic) firstPublic = { address, family };
  }

  return { parsed, address: firstPublic.address, family: firstPublic.family };
}

/**
 * Creates a one-shot undici Agent whose TCP connection is pinned to a specific
 * pre-validated IP address.  The original hostname is preserved in the Host
 * header and SNI so that TLS certificate validation continues to work normally.
 *
 * This eliminates the DNS TOCTOU window: we already checked the IP during
 * validateSafeUrl(); now we force the HTTP stack to connect to *exactly* that
 * address instead of doing a second, independent DNS lookup.
 *
 * @param {string} hostname   - e.g. "example.com"
 * @param {string} resolvedIp - validated public IP returned by validateSafeUrl
 * @returns {UndiciAgent}
 */
function createPinnedAgent(hostname, resolvedIp) {
  const connector = buildConnector({ rejectUnauthorized: true });
  return new UndiciAgent({
    connect(opts, callback) {
      connector(
        {
          ...opts,
          hostname: resolvedIp, // connect to the pre-validated IP directly
          servername: hostname, // TLS SNI uses original hostname
        },
        callback
      );
    }
  });
}

/**
 * Fetches a URL using a connection pinned to a pre-validated IP address,
 * bypassing any secondary DNS resolution by the HTTP client.
 *
 * The Host header is set to the original hostname so virtual hosting works.
 * TLS certificate verification is NOT disabled.
 *
 * @param {URL} parsedUrl      - validated URL object
 * @param {string} resolvedIp  - pre-validated public IP from validateSafeUrl
 * @param {object} [options]   - additional fetch options (headers, signal, etc.)
 * @returns {Promise<Response>}
 */
export async function fetchPinned(parsedUrl, resolvedIp, options = {}) {
  const { fetch: undiciFetch } = await import('undici');
  const agent = createPinnedAgent(parsedUrl.hostname, resolvedIp);
  try {
    return await undiciFetch(parsedUrl.toString(), {
      ...options,
      dispatcher: agent,
      headers: {
        ...(options.headers || {}),
        Host: parsedUrl.host // preserve original Host header for virtual hosting
      }
    });
  } finally {
    agent.close().catch(() => {});
  }
}

/**
 * Cleanly strips HTML tags, script, styles, and extracts readable text.
 * @param {string} html
 * @returns {{ title: string, text: string }}
 */
export function extractTextFromHtml(html) {
  if (!html || typeof html !== 'string') return { title: 'Web Document', text: '' };

  // Extract <title> if present
  let title = 'Web Document';
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  if (titleMatch && titleMatch[1]) {
    title = titleMatch[1].replace(/\s+/g, ' ').trim().slice(0, 150);
  }

  // Strip non-content blocks
  let text = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<header[\s\S]*?<\/header>/gi, ' ')
    .replace(/<nav[\s\S]*?<\/nav>/gi, ' ')
    .replace(/<footer[\s\S]*?<\/footer>/gi, ' ')
    .replace(/<iframe[\s\S]*?<\/iframe>/gi, ' ');

  // Strip remaining HTML tags
  text = text.replace(/<[^>]+>/g, ' ');

  // Decode common HTML entities
  text = text
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>');

  // Normalize whitespace
  text = text.replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n\n').trim();

  return { title, text };
}

/**
 * Safely fetches a website and extracts its content with SSRF protection.
 * Follows redirects manually to validate each target URL.
 * @param {string} urlString
 * @param {number} maxRedirects
 * @returns {Promise<{ title: string, text: string, url: string }>}
 */
export async function fetchWebsiteContent(urlString, maxRedirects = 3, { signal } = {}) {
  let currentUrl = urlString;
  let response = null;

  for (let hop = 0; hop <= maxRedirects; hop++) {
    // validateSafeUrl now returns { parsed, address, family } — the resolved IP
    // is used to pin the HTTP connection, closing the DNS TOCTOU window.
    const { parsed: validatedUrl, address: resolvedIp } = await validateSafeUrl(currentUrl);

    try {
      // Use fetchPinned so the HTTP client connects to the already-validated IP
      // rather than performing a fresh DNS resolution (which could differ).
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), NEOBOOK_CONFIG.FETCH_TIMEOUT_MS);
      if (signal) signal.addEventListener('abort', () => controller.abort(), { once: true });
      try {
        response = await fetchPinned(validatedUrl, resolvedIp, {
          method: 'GET',
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 NeoBook/2.0',
            'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,text/plain;q=0.8,*/*;q=0.5'
          },
          redirect: 'manual',
          signal: controller.signal
        });
      } finally {
        clearTimeout(timeoutId);
      }
    } catch (fetchErr) {
      if (signal?.aborted) throw fetchErr;
      if (fetchErr.name === 'AbortError' || fetchErr.code === 'UPSTREAM_TIMEOUT') {
        throw Object.assign(new Error('Fetching website timed out after 10 seconds.'), { status: 504, code: 'UPSTREAM_TIMEOUT' });
      }
      throw new Error(`Failed to fetch website: ${fetchErr.message}`);
    }

    // Handle redirects safely: each redirect target is re-validated and re-pinned.
    if (response.status >= 300 && response.status < 400) {
      if (hop >= maxRedirects) {
        throw new Error(`Too many redirects (limit is ${maxRedirects}).`);
      }
      const redirectLocation = response.headers.get('location');
      if (!redirectLocation) {
        throw new Error(`Received redirect status ${response.status} with no Location header.`);
      }
      currentUrl = new URL(redirectLocation, currentUrl).toString();
      continue;
    }

    if (!response.ok) {
      throw new Error(`Website returned HTTP status ${response.status} ${response.statusText}`);
    }

    break;
  }

  // Ensure content type is HTML or plain text
  const contentType = response.headers.get('content-type') || '';
  if (!contentType.includes('text/') && !contentType.includes('html') && !contentType.includes('xml')) {
    throw new Error(`Unsupported content type (${contentType}). Only HTML and text web pages can be processed.`);
  }

  // Enforce a hard response body size limit before reading into memory.
  const contentLength = parseInt(response.headers.get('content-length'), 10);
  if (!isNaN(contentLength) && contentLength > MAX_FETCH_BODY_BYTES * 2) {
    throw new Error(`Website response size (${contentLength} bytes) exceeds maximum limit.`);
  }

  // Enforce a hard response body size limit before reading into memory.
  // This prevents a malicious server sending a huge body to exhaust RAM/CPU.
  let rawBody;
  if (response.body) {
    const reader = response.body.getReader();
    const chunks = [];
    let totalBytes = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > MAX_FETCH_BODY_BYTES) {
        reader.cancel().catch(() => {});
        break;
      }
      chunks.push(value);
    }
    const combined = new Uint8Array(totalBytes > MAX_FETCH_BODY_BYTES ? MAX_FETCH_BODY_BYTES : totalBytes);
    let offset = 0;
    for (const chunk of chunks) {
      combined.set(chunk, offset);
      offset += chunk.byteLength;
    }
    rawBody = new TextDecoder().decode(combined);
  } else {
    rawBody = await response.text();
  }

  const { title, text } = extractTextFromHtml(rawBody);

  if (!text || text.length < 50) {
    throw new Error('The web page contains insufficient readable text or is protected by client-side JavaScript rendering.');
  }

  const truncatedText = text.slice(0, NEOBOOK_CONFIG.MAX_TEXT_SOURCE_CHARS);

  return {
    title: title || 'Web Page',
    text: truncatedText,
    url: currentUrl
  };
}

// ── YouTube Transcript Extraction ──────────────────────────────────────────────

/**
 * Extracts the 11-character YouTube video ID from various URL formats.
 * @param {string} urlString
 * @returns {string|null}
 */
export function extractYouTubeVideoId(urlString) {
  if (typeof urlString !== 'string') return null;
  const match = urlString.match(/(?:youtube\.com\/(?:[^\/]+\/.+\/|(?:v|e(?:mbed)?)\/|.*[?&]v=)|youtu\.be\/|youtube\.com\/shorts\/)([^"&?\/\s]{11})/i);
  return match ? match[1] : null;
}

/**
 * Formats seconds into [MM:SS] or [HH:MM:SS]
 * @param {number} totalSeconds
 * @returns {string}
 */
export function formatTimestamp(totalSeconds) {
  const secs = Math.floor(totalSeconds);
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = secs % 60;
  if (h > 0) {
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/**
 * NotebookLM-style multimodal YouTube Analyzer:
 * Uses Gemini API to understand public YouTube videos directly (audio & visuals)
 * to extract themes, high-weightage chapters, topics, formulas, dates, and timestamps.
 * @param {string} videoId
 * @param {string} title
 * @returns {Promise<{ title: string, text: string, videoId: string, segments: Array<{ timestamp: string, text: string }> } | null>}
 */
export async function analyzeYouTubeWithGemini(videoId, title, signal) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`;
  const prompt = `Analyze this YouTube video completely and objectively for research and study notes (like Google NotebookLM).
Produce a comprehensive, deeply informative research document covering:
1. Core Themes, Central Concepts, and High-Weightage Chapters & Topics.
2. Step-by-step explanations, key principles, strategies, formulas, dates, or definitions mentioned.
3. Detailed chronological sections with approximate timestamps [MM:SS] so students can verify citations.

Write in a clear, structured format suitable for study and reference.`;

  try {
    const res = await fetchWithRetry(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal,
      body: JSON.stringify({
        contents: [{
          parts: [
            { text: prompt },
            {
              file_data: {
                file_uri: `https://www.youtube.com/watch?v=${videoId}`,
                mime_type: 'video/mp4'
              }
            }
          ]
        }]
      })
    }, { maxRetries: 1, timeoutMs: 150_000 });

    if (!res.ok) {
      console.warn('[NeoBook] Gemini YouTube analysis status:', res.status);
      return null;
    }

    const data = await res.json();
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text || text.length < 50) return null;
    const reportedInputTokens = data.usageMetadata?.promptTokenCount;
    const reportedOutputTokens = data.usageMetadata?.candidatesTokenCount;
    const usageSource = Number.isFinite(reportedInputTokens) && Number.isFinite(reportedOutputTokens)
      ? 'provider'
      : 'estimate';
    const inputTokens = Number.isFinite(reportedInputTokens)
      ? reportedInputTokens
      : Math.ceil(prompt.length / 4) + 1_024;
    const outputTokens = Number.isFinite(reportedOutputTokens)
      ? reportedOutputTokens
      : Math.ceil(text.length / 4);

    const segments = [];
    const lines = text.split('\n');
    let currentTs = '00:00';
    for (const line of lines) {
      const tsMatch = line.match(/\[(\d{1,2}:\d{2}(?::\d{2})?)\]/);
      if (tsMatch) {
        currentTs = tsMatch[1];
      }
      if (line.trim().length > 10) {
        segments.push({ timestamp: currentTs, text: line.trim() });
      }
    }

    return {
      title,
      text: text.trim().slice(0, NEOBOOK_CONFIG.MAX_TEXT_SOURCE_CHARS),
      videoId,
      segments: segments.length > 0 ? segments : [{ timestamp: '00:00', text: text.slice(0, 300) }],
      tokenUsage: { inputTokens, outputTokens, usageSource }
    };
  } catch (gemErr) {
    if (signal?.aborted) throw gemErr;
    if (gemErr.code === 'UPSTREAM_TIMEOUT') throw gemErr;
    console.warn('[NeoBook] Gemini multimodal YouTube analysis error:', gemErr.message);
    return null;
  }
}

/**
 * Extracts transcripts/captions from a YouTube video URL.
 * Uses official oEmbed for metadata and the YouTube InnerTube API for captions to bypass 429 scraping blocks.
 * If captions are disabled or unavailable, falls back to Gemini Multimodal Video Analysis (NotebookLM style).
 * @param {string} urlString
 * @returns {Promise<{ title: string, text: string, videoId: string, segments: Array<{ timestamp: string, text: string }> }>}
 */
export async function extractYouTubeTranscript(urlString, { signal } = {}) {
  const videoId = extractYouTubeVideoId(urlString);
  if (!videoId) {
    throw new Error('Invalid YouTube video link. Please provide a standard YouTube video or Shorts URL.');
  }

  // 1. Resolve video title reliably via YouTube oEmbed (avoids 429 block on video page)
  let title = 'YouTube Video';
  let authorName = '';
  try {
    const oembedRes = await fetchWithRetry(`https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${videoId}&format=json`, {
      headers: {
        'Accept': 'application/json',
        'User-Agent': 'NeoBook/2.0 Research Notebook'
      },
      signal
    }, { maxRetries: 1, timeoutMs: NEOBOOK_CONFIG.FETCH_TIMEOUT_MS });
    if (oembedRes.ok) {
      const oembedData = await oembedRes.json();
      if (oembedData.title) {
        title = oembedData.title.trim();
      }
      if (oembedData.author_name) {
        authorName = oembedData.author_name.trim();
      }
    }
  } catch (oembedErr) {
    if (signal?.aborted) throw oembedErr;
    console.warn('[NeoBook] oEmbed title lookup deferred:', oembedErr.message);
  }

  // 2. Fetch Caption Tracks via InnerTube Android Client (bypasses datacentre 429 rate limiting)
  let captionTracks = [];
  let videoDescription = '';
  try {
    const itRes = await fetchWithRetry('https://www.youtube.com/youtubei/v1/player?prettyPrint=false', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'com.google.android.youtube/20.10.38 (Linux; U; Android 14)',
      },
      body: JSON.stringify({
        context: {
          client: {
            clientName: 'ANDROID',
            clientVersion: '20.10.38',
          },
        },
        videoId: videoId,
      }),
      signal
    }, { maxRetries: 1, timeoutMs: NEOBOOK_CONFIG.FETCH_TIMEOUT_MS });

    if (itRes.ok) {
      const itData = await itRes.json();
      captionTracks = itData?.captions?.playerCaptionsTracklistRenderer?.captionTracks || [];
      if (itData?.videoDetails?.shortDescription) {
        videoDescription = itData.videoDetails.shortDescription;
      }
      if (title === 'YouTube Video' && itData?.videoDetails?.title) {
        title = itData.videoDetails.title;
      }
    }
  } catch (itErr) {
    if (signal?.aborted) throw itErr;
    console.warn('[NeoBook] InnerTube caption lookup failed:', itErr.message);
  }

  // 3. Fallback: HTML scraping of watch page if InnerTube didn't return tracks
  if (!captionTracks || captionTracks.length === 0) {
    try {
      const watchUrl = `https://www.youtube.com/watch?v=${videoId}`;
      const response = await fetchWithRetry(watchUrl, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
          'Accept-Language': 'en-US,en;q=0.9'
        },
        signal
      }, { maxRetries: 1, timeoutMs: NEOBOOK_CONFIG.FETCH_TIMEOUT_MS });

      if (response.ok) {
        const html = await response.text();
        if (title === 'YouTube Video') {
          const titleMatch = html.match(/<title>([\s\S]*?) - YouTube<\/title>/i) || html.match(/<title>([\s\S]*?)<\/title>/i);
          if (titleMatch && titleMatch[1]) {
            title = titleMatch[1].trim();
          }
        }
        const captionTracksMatch = html.match(/"captionTracks":\s*(\[[^\]]+\])/);
        if (captionTracksMatch && captionTracksMatch[1]) {
          try {
            captionTracks = JSON.parse(captionTracksMatch[1]);
          } catch {
            // ignore
          }
        }
      }
    } catch (scrapErr) {
      if (signal?.aborted) throw scrapErr;
      console.warn('[NeoBook] Web fallback caption lookup failed:', scrapErr.message);
    }
  }

  // 4. If caption tracks are found, parse them
  if (Array.isArray(captionTracks) && captionTracks.length > 0) {
    let selectedTrack = captionTracks.find(t => t.languageCode === 'en' || (t.vssId && t.vssId.includes('.en')));
    if (!selectedTrack) {
      selectedTrack = captionTracks.find(t => t.languageCode === 'hi' || (t.vssId && t.vssId.includes('.hi')));
    }
    if (!selectedTrack) {
      selectedTrack = captionTracks[0];
    }

    if (selectedTrack && selectedTrack.baseUrl) {
      try {
        const trackUrl = selectedTrack.baseUrl;
        const trackRes = await fetchWithRetry(trackUrl, { signal }, { maxRetries: 1, timeoutMs: NEOBOOK_CONFIG.FETCH_TIMEOUT_MS });
        if (trackRes.ok) {
          const trackXml = await trackRes.text();
          const segments = [];
          let fullText = '';

          if (trackXml.includes('<p t=')) {
            const pRegex = /<p\s+t="(\d+)"[^>]*>([\s\S]*?)<\/p>/gi;
            let match;
            while ((match = pRegex.exec(trackXml)) !== null) {
              const ms = parseInt(match[1], 10) || 0;
              const cleanText = match[2]
                .replace(/<[^>]+>/g, '')
                .replace(/&amp;/g, '&')
                .replace(/&#39;/g, "'")
                .replace(/&quot;/g, '"')
                .replace(/&lt;/g, '<')
                .replace(/&gt;/g, '>')
                .replace(/\n/g, ' ')
                .trim();

              if (cleanText) {
                const timestamp = formatTimestamp(ms / 1000);
                segments.push({ timestamp, text: cleanText });
                fullText += `[${timestamp}] ${cleanText}\n`;
              }
            }
          } else {
            const textTagRegex = /<text\s+start="([\d.]+)"(?:\s+dur="[\d.]+")?[^>]*>([\s\S]*?)<\/text>/gi;
            let match;
            while ((match = textTagRegex.exec(trackXml)) !== null) {
              const startSec = parseFloat(match[1]) || 0;
              const cleanText = match[2]
                .replace(/&amp;/g, '&')
                .replace(/&#39;/g, "'")
                .replace(/&quot;/g, '"')
                .replace(/&lt;/g, '<')
                .replace(/&gt;/g, '>')
                .replace(/\n/g, ' ')
                .trim();

              if (cleanText) {
                const timestamp = formatTimestamp(startSec);
                segments.push({ timestamp, text: cleanText });
                fullText += `[${timestamp}] ${cleanText}\n`;
              }
            }
          }

          if (segments.length > 0 && fullText.trim().length > 30) {
            return {
              title,
              text: fullText.trim().slice(0, NEOBOOK_CONFIG.MAX_TEXT_SOURCE_CHARS),
              videoId,
              segments
            };
          }
        }
      } catch (trackErr) {
        if (signal?.aborted) throw trackErr;
        console.warn('[NeoBook] Error parsing caption stream, falling back to multimodal analysis:', trackErr.message);
      }
    }
  }

  // 5. NOTEBOOKLM MULTIMODAL FALLBACK:
  // When captions are not available/blocked, use Gemini Multimodal Video API to extract the theme, chapters, and topics!
  console.log(`[NeoBook] Using NotebookLM-style multimodal AI analysis for video: ${title}`);
  const geminiResult = await analyzeYouTubeWithGemini(videoId, title, signal);
  if (geminiResult && geminiResult.text && geminiResult.text.length > 50) {
    return geminiResult;
  }

  // 6. Last Resilient Fallback: Index video metadata and description if all else fails
  if (videoDescription && videoDescription.length > 20) {
    const fallbackText = `Video: ${title}\nCreator: ${authorName || 'YouTube Creator'}\n\nDescription & Topics:\n${videoDescription}`;
    return {
      title,
      text: fallbackText.slice(0, NEOBOOK_CONFIG.MAX_TEXT_SOURCE_CHARS),
      videoId,
      segments: [{ timestamp: '00:00', text: fallbackText.slice(0, 300) }]
    };
  }

  throw new Error(
    `Could not extract content for "${title}". Please ensure the video is public or paste the notes as a Text Note.`
  );
}

// ── PDF Text Extraction ────────────────────────────────────────────────────────

/**
 * Extracts text page-by-page from a PDF buffer using PDFParse.
 * @param {Buffer|Uint8Array} pdfBuffer
 * @returns {Promise<{ title: string, text: string, pages: Array<{ pageNum: number, text: string }> }>}
 */
export async function extractPdfText(pdfBuffer) {
  if ((!Buffer.isBuffer(pdfBuffer) && !(pdfBuffer instanceof Uint8Array)) || pdfBuffer.length < 10) {
    throw Object.assign(new Error('Invalid or empty PDF file provided.'), { status: 400 });
  }

  if (pdfBuffer.length > NEOBOOK_CONFIG.MAX_SOURCE_SIZE_BYTES) {
    throw Object.assign(
      new Error(`PDF file size exceeds maximum limit of ${NEOBOOK_CONFIG.MAX_SOURCE_SIZE_BYTES / (1024 * 1024)} MB.`),
      { status: 413 }
    );
  }

  if (
    pdfBuffer[0] !== 0x25 ||
    pdfBuffer[1] !== 0x50 ||
    pdfBuffer[2] !== 0x44 ||
    pdfBuffer[3] !== 0x46
  ) {
    throw Object.assign(new Error('The uploaded file is not a valid PDF document.'), { status: 400 });
  }

  const eofIndex = Buffer.from(pdfBuffer).lastIndexOf(Buffer.from('%%EOF'));
  if (eofIndex < 0 || pdfBuffer.length - eofIndex > 1024) {
    throw Object.assign(new Error('The uploaded PDF is incomplete or malformed.'), { status: 400 });
  }

  const parser = new PDFParse({ data: Buffer.from(pdfBuffer) });
  const deadline = Date.now() + NEOBOOK_CONFIG.PDF_PARSE_TIMEOUT_MS;
  const parseWithDeadline = async (operation) => {
    const remaining = deadline - Date.now();
    if (remaining <= 0) throw Object.assign(new Error('PDF processing timed out.'), { status: 408 });

    let timer;
    try {
      return await Promise.race([
        operation,
        new Promise((_, reject) => {
          timer = setTimeout(() => reject(Object.assign(new Error('PDF processing timed out.'), { status: 408 })), remaining);
        })
      ]);
    } finally {
      clearTimeout(timer);
    }
  };

  try {
    const info = await parseWithDeadline(parser.getInfo());
    if (info.total > NEOBOOK_CONFIG.MAX_PDF_PAGE_COUNT) {
      throw Object.assign(
        new Error(`PDF documents may contain no more than ${NEOBOOK_CONFIG.MAX_PDF_PAGE_COUNT} pages.`),
        { status: 413 }
      );
    }

    const textResult = await parseWithDeadline(parser.getText({ first: NEOBOOK_CONFIG.MAX_PDF_PAGE_COUNT }));
    const rawPages = textResult?.pages || [];
    const pages = [];
    let fullText = '';

    for (const page of rawPages) {
      const pageText = (page.text || '').trim();
      if (pageText) {
        pages.push({
          pageNum: page.num || pages.length + 1,
          text: pageText
        });
        fullText += `--- Page ${page.num || pages.length} ---\n${pageText}\n\n`;
      }
    }

    if (pages.length === 0 || !fullText.trim()) {
      throw Object.assign(
        new Error('Could not extract readable text from this PDF. It may contain scanned images without embedded text.'),
        { status: 422 }
      );
    }

    return {
      title: 'Uploaded Document',
      text: fullText.trim().slice(0, NEOBOOK_CONFIG.MAX_TEXT_SOURCE_CHARS),
      pages
    };
  } catch (error) {
    if (error.status) throw error;
    throw Object.assign(new Error('The uploaded PDF could not be safely parsed.'), { status: 422 });
  } finally {
    try {
      await parser.destroy();
    } catch (error) {
      console.warn('[NeoBook] PDF parser cleanup failed.');
    }
  }
}

export function decodePdfBase64(value) {
  if (typeof value !== 'string' || !value.trim()) {
    throw Object.assign(new Error('PDF file data is missing or empty.'), { status: 400 });
  }

  const base64 = value.trim().replace(/^data:application\/pdf;base64,/i, '');
  const maxEncodedLength = Math.ceil(NEOBOOK_CONFIG.MAX_SOURCE_SIZE_BYTES / 3) * 4;
  if (base64.length > maxEncodedLength) {
    throw Object.assign(
      new Error(`PDF file size exceeds maximum limit of ${NEOBOOK_CONFIG.MAX_SOURCE_SIZE_BYTES / (1024 * 1024)} MB.`),
      { status: 413 }
    );
  }
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(base64) || base64.length % 4 !== 0) {
    throw Object.assign(new Error('PDF file data is not valid base64.'), { status: 400 });
  }

  const buffer = Buffer.from(base64, 'base64');
  if (buffer.toString('base64') !== base64) {
    throw Object.assign(new Error('PDF file data is not valid base64.'), { status: 400 });
  }
  if (buffer.length > NEOBOOK_CONFIG.MAX_SOURCE_SIZE_BYTES) {
    throw Object.assign(
      new Error(`PDF file size exceeds maximum limit of ${NEOBOOK_CONFIG.MAX_SOURCE_SIZE_BYTES / (1024 * 1024)} MB.`),
      { status: 413 }
    );
  }
  return buffer;
}

// ── Text Input Sanitization ────────────────────────────────────────────────────

/**
 * Sanitizes and validates raw text/notes input.
 * @param {string} rawText
 * @param {string} customTitle
 * @returns {{ title: string, text: string }}
 */
export function processRawTextInput(rawText, customTitle = '') {
  if (typeof rawText !== 'string' || !rawText.trim()) {
    throw new Error('Source text content cannot be empty.');
  }

  const cleanText = rawText.trim().slice(0, NEOBOOK_CONFIG.MAX_TEXT_SOURCE_CHARS);
  const title = (customTitle && typeof customTitle === 'string' && customTitle.trim())
    ? customTitle.trim().slice(0, 120)
    : cleanText.slice(0, 40).replace(/\n/g, ' ') + '...';

  return {
    title,
    text: cleanText
  };
}

// ── Text Chunking for RAG Retrieval ───────────────────────────────────────────

/**
 * Splits source content into overlapping semantic chunks tagged with source metadata
 * (sourceId, title, type, pageNum, timestamp, url, chunkIndex).
 * @param {{
 *   sourceId: string,
 *   title: string,
 *   type: 'url'|'youtube'|'pdf'|'text',
 *   text: string,
 *   pages?: Array<{ pageNum: number, text: string }>,
 *   segments?: Array<{ timestamp: string, text: string }>,
 *   url?: string
 * }} source
 * @returns {Array<{
 *   chunkId: string,
 *   sourceId: string,
 *   sourceTitle: string,
 *   sourceType: string,
 *   chunkIndex: number,
 *   text: string,
 *   metadata: { pageNum?: number, timestamp?: string, url?: string }
 * }>}
 */
export function chunkSourceContent(source) {
  const { sourceId, title, type, text, pages, segments, url } = source;
  const chunks = [];
  const chunkSize = NEOBOOK_CONFIG.CHUNK_SIZE_CHARS;
  const overlap = NEOBOOK_CONFIG.CHUNK_OVERLAP_CHARS;

  // Case 1: PDF with distinct pages
  if (type === 'pdf' && Array.isArray(pages) && pages.length > 0) {
    let globalIndex = 0;
    for (const page of pages) {
      const pageText = page.text;
      let start = 0;
      while (start < pageText.length) {
        const end = Math.min(start + chunkSize, pageText.length);
        const chunkText = pageText.slice(start, end).trim();
        if (chunkText.length > 30) {
          chunks.push({
            chunkId: `${sourceId}_c${globalIndex}`,
            sourceId,
            sourceTitle: title,
            sourceType: type,
            chunkIndex: globalIndex++,
            text: chunkText,
            metadata: { pageNum: page.pageNum }
          });
        }
        if (end >= pageText.length) break;
        start += (chunkSize - overlap);
      }
    }
    return chunks;
  }

  // Case 2: YouTube with timed segments
  if (type === 'youtube' && Array.isArray(segments) && segments.length > 0) {
    let globalIndex = 0;
    let currentBlock = '';
    let startTimestamp = segments[0]?.timestamp || '00:00';

    for (const seg of segments) {
      currentBlock += ` ${seg.text}`;
      if (currentBlock.length >= chunkSize) {
        chunks.push({
          chunkId: `${sourceId}_c${globalIndex}`,
          sourceId,
          sourceTitle: title,
          sourceType: type,
          chunkIndex: globalIndex++,
          text: currentBlock.trim(),
          metadata: { timestamp: startTimestamp }
        });
        currentBlock = seg.text; // slight overlap
        startTimestamp = seg.timestamp;
      }
    }

    if (currentBlock.trim().length > 20) {
      chunks.push({
        chunkId: `${sourceId}_c${globalIndex}`,
        sourceId,
        sourceTitle: title,
        sourceType: type,
        chunkIndex: globalIndex,
        text: currentBlock.trim(),
        metadata: { timestamp: startTimestamp }
      });
    }
    return chunks;
  }

  // Case 3: URL or generic text
  let start = 0;
  let globalIndex = 0;
  while (start < text.length) {
    const end = Math.min(start + chunkSize, text.length);
    const chunkText = text.slice(start, end).trim();
    if (chunkText.length > 30) {
      chunks.push({
        chunkId: `${sourceId}_c${globalIndex}`,
        sourceId,
        sourceTitle: title,
        sourceType: type,
        chunkIndex: globalIndex++,
        text: chunkText,
        metadata: { url: url || undefined }
      });
    }
    if (end >= text.length) break;
    start += (chunkSize - overlap);
  }

  return chunks;
}
