(async()=>{try{
const v='https://www.gstatic.com/firebasejs/10.12.5/';
const{initializeApp}=await import(v+'firebase-app.js');
const{getFirestore,doc,getDoc}=await import(v+'firebase-firestore.js');
const s=await getDoc(doc(getFirestore(initializeApp({apiKey:"AIzaSyDLeM4MrsA1Q8zq7_QcQfTJKk049vOVOO4",authDomain:"envizionwork.firebaseapp.com",databaseURL:"https://envizionwork-default-rtdb.firebaseio.com",projectId:"envizionwork",storageBucket:"envizionwork.firebasestorage.app",messagingSenderId:"706251024837",appId:"1:706251024837:web:4c931733d3a9f430a703ac",measurementId:"G-9CL929H67Z"})),'settings','site'));
if(!s.data()?.catalogEnabled)return;
for(const[box,before]of[['nav','a.btn'],['footer .wrap','p']]){const e=document.querySelector(box);if(!e)continue;const a=document.createElement('a');a.href='home.html#shop';a.textContent='Products';e.insertBefore(a,e.querySelector(before))}
}catch(e){console.warn('Products link:',e)}})();
