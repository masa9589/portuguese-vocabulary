(() => {
  const updateStatus = (msg) => {const el=document.getElementById('offlineStatus');if(el)el.textContent=msg;};
  if (!('serviceWorker' in navigator)) {updateStatus('このブラウザはオフライン機能に対応していません。');return;}
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./service-worker.js',{updateViaCache:'none'}).then(()=>navigator.serviceWorker.ready).then(()=>{
      updateStatus(!navigator.serviceWorker.controller?'オフライン準備済み。アプリを一度閉じて再度開いてください。':navigator.onLine?'オフライン準備済み：この端末でテキスト学習できます。':'オフラインで学習中：履歴は端末に保存されます。');
    }).catch(err=>{console.warn('Offline setup unavailable:',err);updateStatus('オフライン準備に失敗しました。オンラインで再読み込みしてください。');});
    navigator.serviceWorker.addEventListener('controllerchange',()=>updateStatus('更新の準備ができました。学習を終えてから一度閉じ、再度開いてください。'));
    window.addEventListener('online',()=>updateStatus(navigator.serviceWorker.controller?'オンライン・オフライン準備済み。':'オンラインです。オフライン準備を確認しています。'));
    window.addEventListener('offline',()=>updateStatus('オフラインで学習中：履歴は端末に保存されます。'));
  });
})();
