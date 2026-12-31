// The account service of account.js, on Firebase: sign-in, and one document for each learner,
// users/{uid}/progress/ielts = { data: { "<key>": "<raw string>" }, at }. Loaded only by someone who
// signs in or is signed in. The whole of Firebase is behind this file.
window.AccountFirebase = async (config) => {
  const from = (name) => import('https://www.gstatic.com/firebasejs/13.5.1/firebase-' + name + '.js');
  const [{ initializeApp }, A, F] = await Promise.all([from('app'), from('auth'), from('firestore-lite')]);
  const app = initializeApp(config), auth = A.getAuth(app), db = F.getFirestore(app);
  auth.languageCode = 'th'; // the mail for a new password
  const google = new A.GoogleAuthProvider();
  google.setCustomParameters({ prompt: 'select_account' }); // a shared computer: always ask which account
  return {
    watch: (fn) => A.onAuthStateChanged(auth, (u) => fn(u && { uid: u.uid, name: u.displayName || '', email: u.email || '' })),
    google: () => A.signInWithPopup(auth, google),
    enter: (email, password) => A.signInWithEmailAndPassword(auth, email, password),
    join: (email, password) => A.createUserWithEmailAndPassword(auth, email, password),
    reset: (email) => A.sendPasswordResetEmail(auth, email),
    leave: () => A.signOut(auth),
    // decide(what the account holds) gives the keys to write. Run again when another device wrote in between.
    change: (uid, decide) => F.runTransaction(db, async (tx) => {
      const ref = F.doc(db, 'users', uid, 'progress', 'ielts'), snap = await tx.get(ref);
      const data = decide((snap.exists() && snap.data().data) || {});
      // merge: only the keys named are written. The keys hold dots, so never update() with a path.
      if (Object.keys(data).length) tx.set(ref, { data, at: F.serverTimestamp() }, { merge: true });
    }),
  };
};
