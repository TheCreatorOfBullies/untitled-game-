// Реестр динозавров: зипы в /dinosaurs/ подхватываются автоматически на сборке.
const zipUrls = import.meta.glob('/dinosaurs/*.zip', {
  query: '?url',
  import: 'default',
  eager: true,
});

export function listDinosaurs() {
  return Object.entries(zipUrls)
    .map(([path, url]) => {
      const file = path.split('/').pop();
      const id = file.replace(/\.zip$/i, '');
      return { id, name: pretty(id), url };
    })
    .sort((a, b) => a.name.localeCompare(b.name, 'ru'));
}

export function pretty(id) {
  return id
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function randomOpponent(entry, list = listDinosaurs()) {
  const others = list.filter((d) => d.id !== entry?.id);
  if (others.length) return others[Math.floor(Math.random() * others.length)];
  if (list.length) return list[0];
  return null; // противник-заглушка
}
