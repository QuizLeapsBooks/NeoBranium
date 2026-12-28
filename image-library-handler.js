function toIso(value) {
    if (value?.toDate) return value.toDate().toISOString();
    return value instanceof Date ? value.toISOString() : value || null;
}

function isValidImageId(value) {
    return typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(value);
}

export function createImageLibraryHandler({ db, admin }) {
    const timestamp = () => admin?.firestore?.FieldValue?.serverTimestamp
        ? admin.firestore.FieldValue.serverTimestamp()
        : new Date();

    return {
        async list(req, res) {
            const userId = req.uid;
            const imageType = req.query?.type;
            const query = typeof req.query?.q === 'string' ? req.query.q.trim().toLowerCase().slice(0, 100) : '';
            if (!db) return res.status(503).json({ success: false, error: 'Firestore database is unavailable.' });
            if (!['uploaded', 'generated'].includes(imageType)) {
                return res.status(400).json({ success: false, error: 'Choose uploaded or generated images.' });
            }

            try {
                const userRef = db.collection('users').doc(userId);
                const librarySnap = await userRef.collection('imageLibrary').get();
                const records = new Map();
                const hiddenImageIds = new Set();
                for (const doc of librarySnap.docs || []) {
                    const data = doc.data();
                    if (data.hidden === true) hiddenImageIds.add(doc.id);
                    if (data.hidden === true || data.imageType !== imageType || data.ownerUid !== userId) continue;
                    records.set(doc.id, {
                        ...data,
                        imageId: doc.id,
                        createdAt: toIso(data.createdAt),
                        updatedAt: toIso(data.updatedAt)
                    });
                }

                // Include pre-library generated image records from earlier conversations.
                if (imageType === 'generated') {
                    const generatedSnap = await userRef.collection('generatedImages').get();
                    for (const doc of generatedSnap.docs || []) {
                        if (records.has(doc.id) || hiddenImageIds.has(doc.id)) continue;
                        const data = doc.data();
                        const image = {
                            ...data,
                            imageId: doc.id,
                            ownerUid: userId,
                            imageType: 'generated',
                            filename: data.filename || `${doc.id}.${data.mimeType === 'image/jpeg' ? 'jpg' : data.mimeType === 'image/webp' ? 'webp' : 'png'}`,
                            createdAt: toIso(data.createdAt),
                            updatedAt: toIso(data.updatedAt)
                        };
                        if (image.url || image.secure_url) records.set(doc.id, image);
                    }
                }

                const images = [...records.values()]
                    .filter(image => !query || String(image.filename || '').toLowerCase().includes(query))
                    .sort((left, right) => String(right.createdAt || '').localeCompare(String(left.createdAt || '')));
                return res.json({ success: true, imageType, images });
            } catch (error) {
                console.error('[Image Library] Could not list images.', error?.code || error?.name || 'unknown');
                return res.status(500).json({ success: false, error: 'Could not load your image library.' });
            }
        },

        async hide(req, res) {
            const userId = req.uid;
            const imageId = req.params?.imageId;
            if (!isValidImageId(imageId)) {
                return res.status(400).json({ success: false, error: 'Invalid image ID.' });
            }
            if (!db) return res.status(503).json({ success: false, error: 'Firestore database is unavailable.' });

            try {
                const userRef = db.collection('users').doc(userId);
                const imageRef = userRef.collection('imageLibrary').doc(imageId);
                const [imageSnap, generatedSnap] = await Promise.all([
                    imageRef.get(),
                    userRef.collection('generatedImages').doc(imageId).get()
                ]);
                if (!imageSnap.exists) {
                    const generated = generatedSnap.exists ? generatedSnap.data() : null;
                    if (!generated || (generated.ownerUid !== userId && generated.userId !== userId)) {
                        return res.status(404).json({ success: false, error: 'Image not found.' });
                    }
                    await imageRef.set({
                        ...generated,
                        imageId,
                        ownerUid: userId,
                        imageType: 'generated',
                        filename: generated.filename || `${imageId}.${generated.mimeType === 'image/jpeg' ? 'jpg' : generated.mimeType === 'image/webp' ? 'webp' : 'png'}`,
                        hidden: true,
                        hiddenAt: timestamp(),
                        updatedAt: timestamp()
                    });
                    return res.json({ success: true, imageId, hidden: true });
                }
                if (imageSnap.data().ownerUid !== userId) {
                    return res.status(404).json({ success: false, error: 'Image not found.' });
                }
                await imageRef.update({
                    hidden: true,
                    hiddenAt: timestamp(),
                    updatedAt: timestamp()
                });
                return res.json({ success: true, imageId, hidden: true });
            } catch (error) {
                console.error('[Image Library] Could not hide image.', error?.code || error?.name || 'unknown');
                return res.status(500).json({ success: false, error: 'Could not hide this image.' });
            }
        }
    };
}
