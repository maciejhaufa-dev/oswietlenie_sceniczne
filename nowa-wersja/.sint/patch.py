import io

p = '../edytor/app.js'
s = io.open(p, encoding='utf-8').read()

old = "    const v = +$('#form-onoff .seg-btn.active')?.dataset.v || 1;"
new = ("    const act = document.querySelector('#form-onoff .seg-btn.active');\n"
       "    const v = act ? +act.dataset.v : 1;")

assert old in s, 'nie znaleziono'
s = s.replace(old, new)
io.open(p, 'w', encoding='utf-8').write(s)
print('podmieniono')
