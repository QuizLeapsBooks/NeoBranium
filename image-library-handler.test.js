import assert from 'node:assert/strict';
import test from 'node:test';
import { createImageLibraryHandler } from './image-library-handler.js';

function createDb() {
    const records = new Map([
        ['users/alice/imageLibrary/up-1', {
            ownerUid: 'alice',
            imageType: 'uploaded',
            filename: 'worksheet.png',
            secure_url: 'https://res.cloudinary.com/demo/image/upload/worksheet.png',
            hidden: false,
            createdAt: new Date('2026-01-02T00:00:00Z')
        }],
        ['users/alice/imageLibrary/gen-1', {
            ownerUid: 'alice',
            imageType: 'generated',
            filename: 'solar-system.png',
            url: 'https://res.cloudinary.com/demo/image/upload/solar-system.png',
            hidden: false,
            createdAt: new Date('2026-01-03T00:00:00Z')
        }],
        ['users/alice/generatedImages/legacy-gen', {
            userId: 'alice',
            imageId: 'legacy-gen',
            url: 'https://res.cloudinary.com/demo/image/upload/legacy-gen.png',
            conversationId: 'conversation-2'
        }]
    ]);
    const doc = path => ({
        async get() {
            const value = records.get(path);
            return { exists: value !== undefined, data: () => value && { ...value } };
        },
        async update(value) {
            records.set(path, { ...records.get(path), ...value });
        },
        async set(value) {
            records.set(path, { ...value });
        }
    });
    const collection = path => ({
        async get() {
            const prefix = `${path}/`;
            const docs = [...records.entries()]
                .filter(([key]) => key.startsWith(prefix))
                .map(([key, value]) => ({ id: key.slice(prefix.length), data: () => ({ ...value }) }));
            return { docs };
        },
        doc(id) {
            const item = doc(`${path}/${id}`);
            return {
                ...item,
                collection(name) {
                    return collection(`${path}/${id}/${name}`);
                }
            };
        }
    });
    return {
        records,
        collection(name) {
            return collection(name);
        }
    };
}

function response() {
    return {
        statusCode: 200,
        status(code) { this.statusCode = code; return this; },
        json(body) { this.body = body; return this; }
    };
}

test('image library lists only the authenticated owner images by tab and filename', async () => {
    const db = createDb();
    const handler = createImageLibraryHandler({ db });
    const res = response();
    await handler.list({ uid: 'alice', query: { type: 'uploaded', q: 'work' } }, res);
    assert.equal(res.body.images.length, 1);
    assert.equal(res.body.images[0].imageId, 'up-1');
    assert.equal(res.body.images[0].filename, 'worksheet.png');
});

test('hiding an image soft-deletes its library record without touching its Cloudinary URL', async () => {
    const db = createDb();
    const handler = createImageLibraryHandler({ db });
    const res = response();
    await handler.hide({ uid: 'alice', params: { imageId: 'gen-1' } }, res);
    assert.equal(res.body.hidden, true);
    const record = db.records.get('users/alice/imageLibrary/gen-1');
    assert.equal(record.hidden, true);
    assert.equal(record.secure_url || record.url, 'https://res.cloudinary.com/demo/image/upload/solar-system.png');

    const listRes = response();
    await handler.list({ uid: 'alice', query: { type: 'generated', q: '' } }, listRes);
    assert.equal(listRes.body.images.some(image => image.imageId === 'gen-1'), false);
});

test('image library hide cannot address another account document', async () => {
    const db = createDb();
    const handler = createImageLibraryHandler({ db });
    const res = response();
    await handler.hide({ uid: 'bob', params: { imageId: 'up-1' } }, res);
    assert.equal(res.statusCode, 404);
    assert.equal(db.records.get('users/alice/imageLibrary/up-1').hidden, false);
});

test('legacy generated images can be hidden without deleting their source metadata', async () => {
    const db = createDb();
    const handler = createImageLibraryHandler({ db });
    const res = response();
    await handler.hide({ uid: 'alice', params: { imageId: 'legacy-gen' } }, res);
    assert.equal(res.body.hidden, true);
    assert.equal(db.records.get('users/alice/generatedImages/legacy-gen').url, 'https://res.cloudinary.com/demo/image/upload/legacy-gen.png');
    assert.equal(db.records.get('users/alice/imageLibrary/legacy-gen').hidden, true);
});
