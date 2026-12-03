import * as THREE from 'three';
import { unzipSync, strFromU8 } from 'fflate';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { MTLLoader } from 'three/addons/loaders/MTLLoader.js';
import { ColladaLoader } from 'three/addons/loaders/ColladaLoader.js';

/**
 * Скачивает .zip, распаковывает в памяти и парсит модель.
 * Поддержка: .glb → .fbx → .dae (Collada) → .obj (+ .mtl и текстуры).
 * Текстуры, лежащие в архиве, отдаются через blob-URL (LoadingManager).
 */
export async function loadDinosaur(entry) {
  const buf = await fetch(entry.url).then((r) => {
    if (!r.ok) throw new Error(`HTTP ${r.status} для ${entry.url}`);
    return r.arrayBuffer();
  });
  const files = unzipSync(new Uint8Array(buf));

  // 1) blob-URL для каждого файла архива
  const entries = [];
  const byBase = new Map();
  for (const [name, data] of Object.entries(files)) {
    if (!data || data.length === 0) continue;
    const base = name.split('/').pop();
    if (!base || base.startsWith('.') || name.includes('__MACOSX')) continue;
    const u8 = data;
    const copy = u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength);
    const url = URL.createObjectURL(new Blob([copy]));
    entries.push({ name, base: base.toLowerCase(), data: u8, url });
    byBase.set(base.toLowerCase(), url);
  }

  // 2) перехват любых текстурных запросов → файл из архива.
  //    JPOG-MTL часто ссылается на несуществующее имя (.dds), а в зипе лежит
  //    png с другим именем — тогда берём ЛЮБОЙ картинка-файл из архива.
  const IMG_EXT = ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'tga', 'dds'];
  const zipImages = entries.filter((e) => IMG_EXT.some((x) => e.base.endsWith('.' + x)));
  const manager = new THREE.LoadingManager();
  manager.setURLModifier((url) => {
    if (url.startsWith('blob:') || url.startsWith('data:')) return url;
    let base = '';
    try {
      base = decodeURIComponent(url.split(/[\\/]/).pop().split('?')[0]).toLowerCase();
    } catch { /* ignore */ }
    const exact = byBase.get(base);
    if (exact) return exact;
    if (zipImages.length && IMG_EXT.some((x) => base.endsWith('.' + x))) {
      // имя не совпало — подменяем на картинку из зипа (уникальную или первую)
      const alt = zipImages.find((im) => base.split('.')[0].slice(0, 6) &&
        im.base.includes(base.split('.')[0].slice(0, 6))) || zipImages[0];
      return alt.url;
    }
    return url;
  });

  const pick = (ext) =>
    entries.filter((e) => e.base.endsWith(ext)).sort((a, b) => a.name.length - b.name.length)[0];
  const slice = (e) => e.data.buffer.slice(e.data.byteOffset, e.data.byteOffset + e.data.byteLength);

  // 3) GLB (приоритет)
  const glb = pick('.glb');
  if (glb) {
    const gltf = await new Promise((res, rej) =>
      new GLTFLoader(manager).parse(slice(glb), '', res, (e) => rej(e || new Error('GLB parse'))),
    );
    return { entry, scene: gltf.scene, animations: gltf.animations || [] };
  }

  // 4) FBX
  const fbx = pick('.fbx');
  if (fbx) {
    const group = new FBXLoader(manager).parse(slice(fbx), '');
    return { entry, scene: group, animations: group.animations || [] };
  }

  // 5) Collada (.dae)
  const dae = pick('.dae');
  if (dae) {
    const res = new ColladaLoader(manager).parse(strFromU8(dae.data), '');
    return { entry, scene: res.scene, animations: res.animations || [] };
  }

  // 6) OBJ (+ MTL)
  const obj = pick('.obj');
  if (obj) {
    let materials = null;
    const mtl = pick('.mtl');
    if (mtl) {
      try {
        materials = new MTLLoader(manager).parse(strFromU8(mtl.data), '');
        materials.preload();
      } catch (e) {
        console.warn('MTL не распарсен:', e);
      }
    }
    const loader = new OBJLoader(manager);
    if (materials) loader.setMaterials(materials);
    const group = loader.parse(strFromU8(obj.data));
    return { entry, scene: group, animations: [] };
  }

  throw new Error(`В архиве ${entry.id}.zip нет поддерживаемых моделей (.glb/.fbx/.dae/.obj)`);
}
