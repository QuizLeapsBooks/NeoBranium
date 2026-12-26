import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getDatabase, ServerValue } from 'firebase-admin/database';
import { FieldPath, FieldValue, getFirestore, Timestamp } from 'firebase-admin/firestore';

function firestore(app) {
  return getFirestore(app);
}
firestore.FieldPath = FieldPath;
firestore.FieldValue = FieldValue;
firestore.Timestamp = Timestamp;

function database(app) {
  return getDatabase(app);
}
database.ServerValue = ServerValue;

const admin = {
  get apps() {
    return getApps();
  },
  initializeApp,
  credential: { cert },
  auth: getAuth,
  firestore,
  database
};

export default admin;
