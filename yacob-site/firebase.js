import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.5/firebase-app.js';
import { getAuth } from 'https://www.gstatic.com/firebasejs/10.12.5/firebase-auth.js';
import { getFirestore } from 'https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js';
export * from 'https://www.gstatic.com/firebasejs/10.12.5/firebase-auth.js';
export * from 'https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js';
// Paste your config from Firebase > Project settings
const config = { apiKey: 'PASTE', authDomain: 'PASTE', projectId: 'PASTE', appId: 'PASTE' };
export const ADMIN = 'envizionupdates@gmail.com';
const fb = initializeApp(config);
export const auth = getAuth(fb), db = getFirestore(fb);