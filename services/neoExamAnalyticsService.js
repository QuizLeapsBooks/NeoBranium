import crypto from 'node:crypto';

export const NEOEXAM_MAX_RECORDS = 500;
export const NEOEXAM_MAX_PAGE_SIZE = 100;
export const NEOEXAM_CLASSIFICATION_VERSION = 'rule-v1';

function text(value, maxLength = 500) {
  return typeof value === 'string' ? value.trim().replace(/\s+/g, ' ').slice(0, maxLength) : '';
}

function boundedDate(value) {
  if (typeof value === 'string') {
    const match = value.match(/^(\d{4}-\d{2}-\d{2})/);
    if (match) return match[1];
  }
  if (value?.toDate) return boundedDate(value.toDate().toISOString());
  return null;
}

function numberOrZero(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
}

function round(value) {
  return Math.round(value * 10) / 10;
}

function normalizeCategoryText(value) {
  return text(value, 120)
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function classifyNeoExamMistake(evaluation = {}, question = {}, modelAnswer = null) {
  if (evaluation.reviewRequired || ['review_required', 'not_found'].includes(evaluation.status)) {
    return {
      category: 'Needs manual review',
      provenance: 'rule',
      classificationVersion: NEOEXAM_CLASSIFICATION_VERSION
    };
  }
  if (evaluation.status === 'unanswered') {
    return {
      category: 'Unanswered',
      provenance: 'rule',
      classificationVersion: NEOEXAM_CLASSIFICATION_VERSION
    };
  }

  if (evaluation.status === 'fully_correct') {
    return null;
  }

  const missing = text(evaluation.whatWasMissing, 400);
  const rationale = text(evaluation.rationale, 400);
  const detected = text(evaluation.detectedAnswer, 400);
  const combined = `${missing} ${rationale} ${detected} ${text(question.text, 500)} ${text(modelAnswer?.correctAnswer, 500)}`.toLowerCase();

  let category = 'Unclassified';
  if (/\b(unit|units|si unit|sign|dimension)\b/.test(combined)) category = 'Incorrect units';
  else if (/\b(formula|identity|theorem|equation)\b/.test(combined) && /\b(missing|wrong|incorrect|did not|didn.t)\b/.test(combined)) category = 'Formula error';
  else if (/\b(calculation|arith|substitution|compute|numerical|result)\b/.test(combined) && /\b(wrong|incorrect|missing|error|mistake)\b/.test(combined)) category = 'Calculation error';
  else if (/\b(keyword|definition|concept|principle|reason|why)\b/.test(combined)) category = 'Conceptual error';
  else if (/\b(step|working|method|process|show)\b/.test(combined) && /\b(missing|incomplete|partial|not shown)\b/.test(combined)) category = 'Missing steps';
  else if (/\bkeyword(s)?\b|\bimportant point(s)?\b|\bmention(ed)?\b/.test(combined)) category = 'Missing important keywords';
  else if (/\b(structure|presentation|layout|label|diagram|format)\b/.test(combined)) category = 'Presentation/structure issue';
  else if (missing || (evaluation.status === 'incorrect' && detected)) category = 'Incomplete answer';

  // Partial credit without specific missing evidence is not inferred as a mistake category.
  if (evaluation.status === 'partially_correct' && !missing && !rationale) return null;

  return {
    category,
    provenance: 'rule',
    classificationVersion: NEOEXAM_CLASSIFICATION_VERSION
  };
}

function safePaperDate(paper) {
  return boundedDate(paper.savedAt) ||
    boundedDate(paper.serverTimestamp) ||
    boundedDate(paper.createdAt);
}

function safeEvaluationDate(evaluation) {
  return boundedDate(evaluation.evaluatedAt) || null;
}

function average(values) {
  if (!values.length) return null;
  return round(values.reduce((sum, value) => sum + value, 0) / values.length);
}

function paginate(items, page, limit) {
  const safePage = Number.isInteger(page) && page > 0 ? page : 1;
  const safeLimit = Number.isInteger(limit) && limit > 0 ? Math.min(limit, NEOEXAM_MAX_PAGE_SIZE) : 20;
  const start = (safePage - 1) * safeLimit;
  return {
    items: items.slice(start, start + safeLimit),
    pagination: {
      page: safePage,
      limit: safeLimit,
      total: items.length,
      hasMore: start + safeLimit < items.length
    }
  };
}

export function createNeoExamAnalyticsService({ firestore, logger = console, cacheTtlMs = 60_000 } = {}) {
  if (!firestore) throw new Error('NeoExam analytics storage is unavailable.');

  const cache = new Map();

  function cacheKey(uid) {
    return `neoexam:${uid}`;
  }

  async function loadOwnerData(uid) {
    const key = cacheKey(uid);
    const cached = cache.get(key);
    if (cached && cached.expiresAt > Date.now()) return cached.value;

    const [paperSnap, evaluationSnap, answerSnap] = await Promise.all([
      firestore.collection('exam_papers').where('ownerUid', '==', uid).limit(NEOEXAM_MAX_RECORDS).get(),
      firestore.collection('paper_evaluations').where('ownerUid', '==', uid).limit(NEOEXAM_MAX_RECORDS).get(),
      firestore.collection('paper_model_answers').where('ownerUid', '==', uid).limit(NEOEXAM_MAX_RECORDS).get()
    ]);

    const papers = new Map();
    paperSnap.forEach(doc => papers.set(doc.id, { paperId: doc.id, ...doc.data() }));

    const evaluations = new Map();
    evaluationSnap.forEach(doc => evaluations.set(doc.id, { paperId: doc.id, ...doc.data() }));

    const modelAnswers = new Map();
    answerSnap.forEach(doc => {
      const data = doc.data();
      modelAnswers.set(doc.id, Array.isArray(data.modelAnswers) ? data.modelAnswers : []);
    });

    const reviewSnap = await firestore.collection('users').doc(uid).collection('neoexam_mistake_reviews').limit(NEOEXAM_MAX_RECORDS).get();
    const reviewed = new Set();
    reviewSnap.forEach(doc => {
      const data = doc.data();
      if (data.reviewed === true) reviewed.add(doc.id);
    });

    const normalizedPapers = [];
    const mistakes = [];
    const questions = [];
    const subjects = new Set();
    const chapters = new Set();

    for (const [paperId, paper] of papers) {
      const evaluation = evaluations.get(paperId);
      if (!evaluation) {
        normalizedPapers.push({
          paperId,
          status: 'generated',
          title: text(paper.title, 160),
          subject: text(paper.metadata?.subject, 80) || 'General',
          chapter: text(paper.metadata?.chapter, 120) || 'Full Syllabus',
          classVal: text(paper.metadata?.classVal, 16),
          difficulty: text(paper.metadata?.difficulty, 40),
          examMode: text(paper.metadata?.examMode, 40),
          totalMarks: numberOrZero(paper.totalMarks),
          date: safePaperDate(paper),
          evaluated: false
        });
        continue;
      }

      const subject = text(paper.metadata?.subject, 80) || 'General';
      const chapter = text(paper.metadata?.chapter, 120) || 'Full Syllabus';
      const date = safeEvaluationDate(evaluation) || safePaperDate(paper);
      subjects.add(subject);
      chapters.add(`${subject}||${chapter}`);

      const paperQuestions = Array.isArray(paper.questions) ? paper.questions : [];
      const modelAnswerList = modelAnswers.get(paperId) || [];
      const modelAnswerMap = new Map(modelAnswerList.map(answer => [answer.questionId, answer]));

      normalizedPapers.push({
        paperId,
        status: 'evaluated',
        title: text(paper.title, 160),
        subject,
        chapter,
        classVal: text(paper.metadata?.classVal, 16),
        difficulty: text(paper.metadata?.difficulty, 40),
        examMode: text(paper.metadata?.examMode, 40),
        totalMarks: numberOrZero(evaluation.totalMaxMarks || paper.totalMarks),
        awardedMarks: numberOrZero(evaluation.totalAwarded),
        percentage: numberOrZero(evaluation.percentage),
        date,
        evaluated: true
      });

      for (const item of (Array.isArray(evaluation.evaluations) ? evaluation.evaluations : [])) {
        const question = paperQuestions.find(q => q.id === item.questionId) || {
          id: item.questionId,
          number: item.questionNumber,
          text: '',
          maxMarks: item.maxMarks
        };
        const modelAnswer = modelAnswerMap.get(item.questionId) || null;
        const questionEntry = {
          paperId,
          subject,
          chapter,
          date,
          questionId: text(item.questionId, 80),
          questionNumber: numberOrZero(item.questionNumber),
          status: text(item.status, 40) || 'not_found',
          maxMarks: numberOrZero(item.maxMarks),
          awardedMarks: numberOrZero(item.awardedMarks),
          reviewRequired: item.reviewRequired === true
        };
        questions.push(questionEntry);

        const classification = classifyNeoExamMistake(item, question, modelAnswer);
        if (!classification) continue;

        const missing = text(item.whatWasMissing, 400);
        const fingerprintSource = normalizeCategoryText(missing);
        const repeatKey = fingerprintSource.length >= 8
          ? `${subject}||${chapter}||${classification.category}||${fingerprintSource.slice(0, 80)}`
          : null;
        const rawMistakeId = `${paperId}:${item.questionId || item.questionNumber}`;
        const mistakeId = crypto.createHash('sha256').update(rawMistakeId).digest('hex').slice(0, 32);

        mistakes.push({
          mistakeId,
          paperId,
          subject,
          chapter,
          title: text(paper.title, 160),
          date,
          questionId: text(item.questionId, 80),
          questionNumber: numberOrZero(item.questionNumber),
          question: text(question.text, 1500),
          detectedAnswer: text(item.detectedAnswer, 1500),
          modelAnswer: text(modelAnswer?.correctAnswer, 5000),
          explanation: text(modelAnswer?.explanation, 1500),
          stepWiseRubric: Array.isArray(modelAnswer?.stepWiseRubric)
            ? modelAnswer.stepWiseRubric.slice(0, 20).map(value => text(value, 500)).filter(Boolean)
            : [],
          marksAwarded: numberOrZero(item.awardedMarks),
          maxMarks: numberOrZero(item.maxMarks),
          whatWasCorrect: text(item.whatWasCorrect, 800),
          whatWasMissing: missing,
          rationale: text(item.rationale, 800),
          status: text(item.status, 40) || 'not_found',
          reviewRequired: item.reviewRequired === true,
          category: classification.category,
          classificationProvenance: classification.provenance,
          classificationVersion: classification.classificationVersion,
          repeatKey,
          repeated: false,
          repeatCount: 1,
          occurrence: 'first',
          personallyReviewed: reviewed.has(mistakeId),
          reviewedAt: null
        });
      }
    }

    const repeatGroups = new Map();
    for (const mistake of mistakes) {
      if (!mistake.repeatKey) continue;
      if (!repeatGroups.has(mistake.repeatKey)) repeatGroups.set(mistake.repeatKey, []);
      repeatGroups.get(mistake.repeatKey).push(mistake);
    }
    for (const entries of repeatGroups.values()) {
      const distinctPapers = new Set(entries.map(entry => entry.paperId));
      if (distinctPapers.size < 2) continue;
      entries.sort((a, b) => String(a.date).localeCompare(String(b.date)));
      entries.forEach((entry, index) => {
        entry.repeated = true;
        entry.repeatCount = entries.length;
        entry.occurrence = index === 0 ? 'first' : 'repeated';
      });
    }

    normalizedPapers.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
    mistakes.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));

    const value = {
      schemaVersion: 1,
      generatedAt: new Date().toISOString(),
      papers: normalizedPapers,
      questions,
      mistakes,
      subjects: [...subjects].sort(),
      chapters: [...chapters].sort()
    };
    cache.set(key, { expiresAt: Date.now() + cacheTtlMs, value });
    return value;
  }

  function matchesFilters(item, { subject, chapter, category, dateFrom, dateTo, search } = {}) {
    if (subject && subject !== 'all' && item.subject !== subject) return false;
    if (chapter && chapter !== 'all' && item.chapter !== chapter) return false;
    if (category && category !== 'all' && item.category !== category) return false;
    if (dateFrom && (!item.date || item.date < dateFrom)) return false;
    if (dateTo && (!item.date || item.date > dateTo)) return false;
    if (search) {
      const haystack = `${item.question} ${item.detectedAnswer} ${item.whatWasMissing} ${item.rationale} ${item.modelAnswer}`.toLowerCase();
      if (!haystack.includes(search.toLowerCase())) return false;
    }
    return true;
  }

  async function getOverview(uid, filters = {}) {
    const data = await loadOwnerData(uid);
    const papers = data.papers.filter(paper => {
      if (filters.subject && filters.subject !== 'all' && paper.subject !== filters.subject) return false;
      if (filters.dateFrom && (!paper.date || paper.date < filters.dateFrom)) return false;
      if (filters.dateTo && (!paper.date || paper.date > filters.dateTo)) return false;
      return true;
    });
    const evaluated = papers.filter(paper => paper.evaluated);
    const questions = data.questions.filter(question => {
      if (filters.subject && filters.subject !== 'all' && question.subject !== filters.subject) return false;
      if (filters.dateFrom && (!question.date || question.date < filters.dateFrom)) return false;
      if (filters.dateTo && (!question.date || question.date > filters.dateTo)) return false;
      return true;
    });
    const mistakes = data.mistakes.filter(mistake => matchesFilters(mistake, filters));
    const statusCounts = questions.reduce((counts, question) => {
      counts[question.status] = (counts[question.status] || 0) + 1;
      return counts;
    }, {});

    const subjectMap = new Map();
    const chapterMap = new Map();
    for (const paper of evaluated) {
      if (!subjectMap.has(paper.subject)) subjectMap.set(paper.subject, []);
      subjectMap.get(paper.subject).push(paper.percentage);
      const chapterKey = `${paper.subject}||${paper.chapter}`;
      if (!chapterMap.has(chapterKey)) chapterMap.set(chapterKey, { subject: paper.subject, chapter: paper.chapter, percentages: [] });
      chapterMap.get(chapterKey).percentages.push(paper.percentage);
    }

    const subjectPerformance = [...subjectMap.entries()].map(([subject, percentages]) => ({
      subject,
      evaluatedPapers: percentages.length,
      averagePercentage: average(percentages)
    })).sort((a, b) => (b.averagePercentage ?? -1) - (a.averagePercentage ?? -1));

    const chapterPerformance = [...chapterMap.values()].map(entry => ({
      subject: entry.subject,
      chapter: entry.chapter,
      evaluatedPapers: entry.percentages.length,
      averagePercentage: average(entry.percentages)
    })).sort((a, b) => (b.averagePercentage ?? -1) - (a.averagePercentage ?? -1));

    return {
      success: true,
      ...data,
      overview: {
        generatedPapers: papers.filter(paper => paper.status === 'generated').length,
        evaluatedPapers: evaluated.length,
        submittedPapers: evaluated.length,
        averagePercentage: average(evaluated.map(paper => paper.percentage)),
        totalQuestions: questions.length,
        correctAnswers: statusCounts.fully_correct || 0,
        partiallyCorrectAnswers: statusCounts.partially_correct || 0,
        incorrectAnswers: statusCounts.incorrect || 0,
        unansweredQuestions: statusCounts.unanswered || 0,
        reviewRequiredAnswers: questions.filter(question => question.reviewRequired).length,
        identifiedMistakes: mistakes.length,
        subjectPerformance,
        chapterPerformance,
        recentPapers: evaluated.slice(0, 8),
        trend: evaluated.slice().reverse().map(paper => ({
          paperId: paper.paperId,
          date: paper.date,
          percentage: paper.percentage,
          subject: paper.subject,
          chapter: paper.chapter
        }))
      },
      mistakes: undefined,
      questions: undefined,
      papers: undefined
    };
  }

  async function getMistakes(uid, filters = {}) {
    const data = await loadOwnerData(uid);
    let mistakes = data.mistakes.filter(mistake => matchesFilters(mistake, filters));
    if (filters.repeated === true || filters.repeated === 'true') mistakes = mistakes.filter(mistake => mistake.repeated);
    if (filters.sort === 'oldest') {
      mistakes.sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));
    } else {
      mistakes.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
    }
    const paged = paginate(mistakes, filters.page, filters.limit);
    return {
      success: true,
      generatedAt: data.generatedAt,
      subjects: data.subjects,
      categories: [...new Set(data.mistakes.map(mistake => mistake.category))].sort(),
      chapters: [...new Set(data.mistakes.filter(mistake => !filters.subject || filters.subject === 'all' || mistake.subject === filters.subject).map(mistake => mistake.chapter))].sort(),
      mistakes: paged.items,
      pagination: paged.pagination
    };
  }

  async function getRepeatedMistakes(uid) {
    const data = await loadOwnerData(uid);
    const repeated = data.mistakes.filter(mistake => mistake.repeated);
    const groups = new Map();
    for (const mistake of repeated) {
      if (!groups.has(mistake.repeatKey)) groups.set(mistake.repeatKey, []);
      groups.get(mistake.repeatKey).push(mistake);
    }
    return {
      success: true,
      groups: [...groups.values()].map(entries => ({
        subject: entries[0].subject,
        chapter: entries[0].chapter,
        category: entries[0].category,
        missingConcept: entries[0].whatWasMissing,
        occurrenceCount: entries.length,
        distinctPapers: new Set(entries.map(entry => entry.paperId)).size,
        entries
      }))
    };
  }

  async function getRecommendations(uid) {
    const data = await loadOwnerData(uid);
    const evaluated = data.papers.filter(paper => paper.evaluated);
    const recommendations = [];

    const chapterMap = new Map();
    for (const paper of evaluated) {
      const key = `${paper.subject}||${paper.chapter}`;
      if (!chapterMap.has(key)) chapterMap.set(key, []);
      chapterMap.get(key).push(paper);
    }
    for (const [key, papers] of chapterMap) {
      if (papers.length < 2) continue;
      papers.sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));
      const averagePercentage = average(papers.map(paper => paper.percentage));
      const [subject, chapter] = key.split('||');
      if (averagePercentage !== null && averagePercentage < 60) {
        recommendations.push({
          kind: 'chapter_revision',
          subject,
          chapter,
          evidence: `${papers.length} comparable evaluations show an average of ${averagePercentage}% in this chapter.`,
          action: `Review ${chapter} fundamentals and retry a focused practice paper.`,
          priority: 'high'
        });
      }
    }

    const categoryMap = new Map();
    for (const mistake of data.mistakes) {
      categoryMap.set(mistake.category, (categoryMap.get(mistake.category) || 0) + 1);
    }
    const categories = [...categoryMap.entries()].filter(([category]) => category !== 'Needs manual review').sort((a, b) => b[1] - a[1]);
    for (const [category, count] of categories.slice(0, 3)) {
      recommendations.push({
        kind: 'mistake_category',
        subject: null,
        chapter: null,
        evidence: `${count} derived mistake entries are classified as "${category}".`,
        action: `Practice questions that target ${category.toLowerCase()} and review the relevant model answers.`,
        priority: count >= 3 ? 'high' : 'medium'
      });
    }

    return { success: true, recommendations: recommendations.slice(0, 8), ruleBased: true };
  }

  async function setMistakeReview(uid, mistakeId, reviewed) {
    if (!/^[a-f0-9]{32}$/.test(mistakeId)) throw new TypeError('Invalid mistake identifier.');
    const data = await loadOwnerData(uid);
    if (!data.mistakes.some(mistake => mistake.mistakeId === mistakeId)) {
      const error = new Error('Mistake record not found.');
      error.status = 404;
      throw error;
    }
    await firestore.collection('users').doc(uid).collection('neoexam_mistake_reviews').doc(mistakeId).set({
      mistakeId,
      reviewed: reviewed === true,
      reviewedAt: new Date().toISOString(),
      updatedBy: uid
    }, { merge: true });

    const key = cacheKey(uid);
    cache.delete(key);
    return { success: true, mistakeId, reviewed: reviewed === true };
  }

  async function getPaper(uid, paperId) {
    if (!/^nb_p_[a-f0-9]{24}$/.test(paperId)) throw new TypeError('Invalid paper identifier.');
    const data = await loadOwnerData(uid);
    const paper = data.papers.find(item => item.paperId === paperId);
    if (!paper) {
      const error = new Error('Evaluated paper not found.');
      error.status = 404;
      throw error;
    }
    return { success: true, paper };
  }

  return {
    loadOwnerData,
    getOverview,
    getMistakes,
    getRepeatedMistakes,
    getRecommendations,
    setMistakeReview,
    getPaper
  };
}
