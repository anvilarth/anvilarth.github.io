const map = document.querySelector('#dedup-map');
const options = Array.from(document.querySelectorAll('[data-case]'));
const base = '/assets/image-dedup/';
const svgNS = 'http://www.w3.org/2000/svg';

async function setupMap() {
  const response = await fetch(base + 'map.json');
  if (!response.ok) throw new Error('Карта недоступна');
  const {points, cases} = await response.json();
  const svg = document.createElementNS(svgNS, 'svg');
  svg.setAttribute('viewBox', '0 0 760 300');
  svg.setAttribute('aria-hidden', 'true');
  const pointCases = new Map();
  options.forEach(button => {
    const id = button.dataset.case;
    pointCases.set(id, id);
    pointCases.set(cases[id][0], id);
    button.addEventListener('click', () => select(id));
  });
  const markers = [];
  for (const [id, x, y] of points) {
    const circle = document.createElementNS(svgNS, 'circle');
    const key = pointCases.get(id);
    circle.setAttribute('cx', x);
    circle.setAttribute('cy', y);
    circle.setAttribute('r', key ? 12 : 3.5);
    if (key) {
      circle.setAttribute('data-highlight', '');
      circle.addEventListener('click', () => select(key));
      markers.push([key, circle]);
    }
    svg.append(circle);
  }

  function select(id) {
    const [neighbor, , detail] = cases[id];
    document.querySelector('#dedup-query').src = base + id + '.jpg';
    document.querySelector('#dedup-match').src = base + neighbor + '.jpg';
    document.querySelector('#dedup-detail').textContent = detail;
    options.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.case === id)));
    markers.forEach(([key, marker]) => marker.toggleAttribute('data-active', key === id));
  }

  map.replaceChildren(svg);
  select(options[0].dataset.case);
}

setupMap().catch(() => {
  map.textContent = 'Карту не удалось загрузить.';
  options.forEach(button => { button.disabled = true; });
});
