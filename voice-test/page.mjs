const escape = (value) =>
  String(value).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function renderPage(characters) {
  const sections = characters
    .map(
      (c) => `<fieldset><legend>${escape(c.name)} <small>${escape(c.role)}</small></legend>
<p lang="te">${escape(c.text)}</p>
${c.takes
  .map(
    (t, i) => `<div class="take"><label><input type="radio" name="${escape(c.id)}" value="${i}" data-file="${escape(t.file)}" data-voice="${escape(t.speaker)}"${i === 0 ? ' checked' : ''}> Voice ${i + 1} <small>${escape(t.speaker)}, speed ${t.pace}, pitch ${t.pitch}${t.aged ? ', older effect' : ''}</small></label>
<audio controls preload="none" src="${escape(t.file)}"></audio></div>`,
  )
  .join('\n')}</fieldset>`,
    )
    .join('\n');
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>Voice test | Audio Creator Studio</title>
<style>
body{font:16px/1.5 system-ui,sans-serif;max-width:760px;margin:40px auto;padding:0 20px;color:#1d1b18;background:#fff}
fieldset{border:1px solid #cfcac2;border-radius:8px;margin:20px 0;padding:12px 18px}
legend{font-weight:600;padding:0 6px}small{color:#625d55;font-weight:400}
p[lang=te]{font-size:20px}.take{margin:14px 0}audio{display:block;width:100%;margin-top:6px}
button{font:inherit;font-weight:600;padding:10px 18px;border:0;border-radius:8px;background:#8a3b12;color:#fff;cursor:pointer}
</style></head><body>
<h1>Voice test</h1>
<p>Choose the best voice for each character, then play the scene.</p>
${sections}
<button type="button" id="play">Play scene</button>
<p id="picked" role="status"></p>
<script>
const picks=()=>[...document.querySelectorAll('input:checked')];
const show=()=>{document.getElementById('picked').textContent='Your picks: '+picks().map(p=>p.name+' = voice '+(Number(p.value)+1)).join(', ')};
document.addEventListener('change',show);show();
let current;
document.getElementById('play').onclick=async()=>{
  document.querySelectorAll('audio').forEach(a=>a.pause());
  if(current)current.pause();
  const run=picks().map(p=>p.dataset.file);
  const next=()=>{const f=run.shift();if(!f)return;current=new Audio(f);current.onended=()=>setTimeout(next,350);current.play()};
  next();
};
</script></body></html>
`;
}
