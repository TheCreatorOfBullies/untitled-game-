import { unzipSync } from 'fflate';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';

/**
 * Скачивает .zip, распаковывает в памяти и парсит модель.
 * Внутри архива ищем .glb (приоритет) или .fbx, игнорируя __MACOSX и текстуры.
 */
export async function loadDinosaur(entry) {
  const buf = await fetch(entry.url).then((r) => {
    if (!r.ok) throw new Error(`HTTP ${r.status} для ${entry.url}`);
    return r.arrayBuffer();
  });
  const files = unzipSync(new Uint8Array(buf));

  const names = Object.keys(files).filter(
    (n) => !n.includes('__MACOSX') && !n.startsWith('.') && files[n].length > 0,
  );
  const glbName =
    names.filter((n) => n.toLowerCase().endsWith('.glb')).sort((a, b) => a.length - b.length)[0];
  const fbxName =
    names.filter((n) => n.toLowerCase().endsWith('.fbx')).sort((a, b) => a.length - b.length)[0];

  if (glbName) {
    const u8 = files[glbName];
    const data = u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength);
    const gltf = await new Promise((res, rej) =>
      new GLTFLoader().parse(data, '', res, (e) => rej(e || new Error('GLB parse error'))),
    );
    return { entry, scene: gltf.scene, animations: gltf.animations || [] };
  }
  if (fbxName) {
    const u8 = files[fbxName];
    const data = u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength);
    const group = new FBXLoader().parse(data, '');
    return { entry, scene: group, animations: group.animations || [] };
  }
  throw new Error(`В архиве ${entry.id}.zip нет .glb/.fbx`);
}
