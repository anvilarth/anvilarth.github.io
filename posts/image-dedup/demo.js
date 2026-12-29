document.querySelectorAll('.dup-wall').forEach(wall => {
  const view = wall.querySelector('.dup-view');
  const pair = view.querySelector('.dup-pair');
  const title = view.querySelector('strong');
  const note = view.querySelector('.dup-text span');
  const tiles = Array.from(wall.querySelectorAll('.dup-tiles button'));

  function show(tile) {
    const name = tile.querySelector('span').textContent;
    const sources = tile.dataset.from.split(' ');
    const joins = Array.from(tile.dataset.join || '');
    pair.style.setProperty('--n', sources.length + 1);
    pair.replaceChildren(...[...sources, tile.dataset.to].map((src, i, all) => {
      const box = document.createElement('div');
      if (tile.dataset.collage && i === all.length - 1) {
        box.append(tile.querySelector('.edit-diptych').cloneNode(true));
        return box;
      }
      const img = document.createElement('img');
      const original = document.querySelector(`img[src="${CSS.escape(src)}"][width][height]`);
      if (original) {
        img.width = Number(original.getAttribute('width'));
        img.height = Number(original.getAttribute('height'));
      } else {
        img.addEventListener('load', () => {
          img.width = img.naturalWidth;
          img.height = img.naturalHeight;
        }, {once: true});
      }
      img.decoding = 'async';
      img.src = src;
      img.alt = i === all.length - 1 ? name : 'Исходная картинка';
      if (i && joins[i - 1] && joins[i - 1] !== '|') box.dataset.join = joins[i - 1];
      box.append(img);
      return box;
    }));
    title.textContent = name;
    note.textContent = tile.dataset.note;
    tiles.forEach(other => other.setAttribute('aria-pressed', String(other === tile)));
  }

  function open(tile) {
    const before = tile.getBoundingClientRect().top;
    show(tile);
    const row = Array.from(tile.parentElement.querySelectorAll('button')).filter(other => other.offsetTop === tile.offsetTop);
    row.at(-1).after(view);
    window.scrollBy({top: tile.getBoundingClientRect().top - before, behavior: 'instant'});
    const hidden = view.getBoundingClientRect().bottom + 16 - window.innerHeight;
    if (hidden > 0) window.scrollBy({top: hidden, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'});
  }

  const kinds = Array.from(wall.querySelectorAll('.kind-list > li > button'));
  if (!kinds.length) {
    tiles.forEach(tile => tile.addEventListener('click', () => open(tile)));
    return;
  }

  const panel = wall.querySelector('.kind-panel');
  const groups = Array.from(wall.querySelectorAll('.dup-group'));
  const drawer = document.createElement('li');
  drawer.className = 'kind-drawer';
  drawer.setAttribute('role', 'presentation');
  if (panel) drawer.append(panel);

  let activeIndex = 0;

  function placeDrawer(kind, reveal) {
    if (!panel || !kind) return;
    const item = kind.closest('li');
    const list = item && item.parentElement;
    if (!list) return;
    const before = kind.getBoundingClientRect().top;
    drawer.remove();
    const items = Array.from(list.children);
    const rowTop = item.offsetTop;
    const row = items.filter(other => Math.abs(other.offsetTop - rowTop) <= 4);
    (row.at(-1) || item).after(drawer);
    if (!reveal) return;
    window.scrollBy({top: kind.getBoundingClientRect().top - before, behavior: 'instant'});
    const rect = drawer.getBoundingClientRect();
    const hidden = rect.bottom + 16 - window.innerHeight;
    if (hidden > 0) {
      const maxShift = Math.max(0, kind.getBoundingClientRect().top - 84);
      const shift = Math.min(hidden, maxShift);
      if (shift > 4) window.scrollBy({top: shift, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'});
    }
  }

  const pick = (index, reveal = false) => {
    activeIndex = index;
    kinds.forEach((kind, i) => kind.setAttribute('aria-pressed', String(i === index)));
    groups.forEach((group, i) => { group.hidden = i !== index; });
    view.hidden = !groups[index].querySelector('.dup-tiles button');
    placeDrawer(kinds[index], reveal);
  };

  tiles.forEach(tile => tile.addEventListener('click', () => show(tile)));
  kinds.forEach((kind, i) => kind.addEventListener('click', () => {
    const cover = kind.querySelector('img')?.getAttribute('src');
    const options = Array.from(groups[i].querySelectorAll('.dup-tiles button'));
    const target = options.find(tile => tile.dataset.to === cover)
      || options.find(tile => tile.dataset.from.split(' ').includes(cover))
      || options[0];
    if (target) show(target);
    pick(i, true);
  }));
  const initial = Math.max(0, kinds.findIndex(kind => kind.getAttribute('aria-pressed') === 'true'));
  pick(initial, false);
  window.addEventListener('resize', () => placeDrawer(kinds[activeIndex], false));
});

document.querySelectorAll('.mix-fig').forEach(figure => {
  const grid = figure.querySelector('div');
  const shots = [...grid.querySelectorAll('img')].map(img => ({
    img, kept: !img.classList.contains('is-extra'),
    values: img.src.match(/mix-(\d)(\d)(\d)/).slice(1).map(Number)
  }));
  const labels = [['Рыжая стена','Бирюзовая стена','Фиолетовая стена'],['Красная миска','Синяя миска','Жёлтая миска'],['День','Закат','Ночь']];
  const describe = (shot, keys) => keys.map(k => labels[k][shot.values[k]]).join(' · ');
  const bar = document.createElement('section');
  bar.className = 'mix-bar';
  bar.innerHTML = '<strong></strong><button type="button"></button>';
  const toggle = bar.querySelector('button');
  const detail = document.createElement('section');
  detail.className = 'mix-detail';
  grid.before(bar);
  grid.after(detail);
  grid.removeAttribute('role');
  grid.removeAttribute('aria-label');
  let reduced = false;
  function select(shot) {
    if (!reduced || shot.kept) return;
    detail.replaceChildren();
    shots.forEach(s => s.tile.classList.remove('chosen','match'));
    shot.tile.classList.add('chosen');
    [[0,1,2],[0,1],[0,2],[1,2]].forEach((keys,i) => {
      const source = i ? shots.find(s => s.kept && keys.every(k => s.values[k] === shot.values[k])) : shot;
      if (i) source.tile.classList.add('match');
      const card = document.createElement('div');
      const photo = source.img.cloneNode();
      photo.className = '';
      const title = document.createElement('b');
      title.textContent = ['Убрали','Стена и миска','Стена и свет','Миска и свет'][i];
      card.append(title,photo,describe(shot,keys));
      detail.append(card);
    });
  }
  shots.forEach(s => {
    const tile = document.createElement('button');
    tile.type = 'button';
    tile.setAttribute('aria-label',describe(s,[0,1,2]));
    tile.className = s.kept ? 'kept' : 'removed';
    s.img.replaceWith(tile);
    s.img.className = '';
    tile.append(s.img);
    s.tile = tile;
    for (const event of ['mouseenter','focus','click']) tile.addEventListener(event,() => select(s));
  });
  function render() {
    figure.classList.toggle('reduced',reduced);
    shots.forEach(s => {
      s.tile.disabled = !reduced || s.kept;
      s.tile.classList.remove('chosen','match');
    });
    bar.querySelector('strong').textContent = reduced ? 'Осталось 9 из 27. Наведи на бледный кадр' : '27 снимков · все сочетания';
    toggle.textContent = reduced ? 'Вернуть все 27' : 'Оставить 9 снимков';
    detail.hidden = !reduced;
    if (reduced) select(shots[2]);
  }
  toggle.onclick = () => {
    reduced = !reduced;
    render();
  };
  render();
});
