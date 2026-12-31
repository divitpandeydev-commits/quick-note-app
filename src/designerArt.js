// Approved designer artwork (Divit chose these on 31 Dec 2026 from the
// 5-designer choice set; Twin Shadow wolf images were rejected — "wolf
// hata do" — and are deliberately NOT included here).
//
// Hosting, honestly: the images are WebP binaries and the GitHub
// connector pushes UTF-8 text only, and no static-hosting deploy is
// available yet (Vercel team access pending). So each theme's images are
// embedded as base64 data URLs in a per-theme module under
// src/designerArt/, resized to 864px wide / WebP q62 (8 images,
// 473 KB binary total vs 3.9 MB originals). The modules are loaded
// lazily — only when that theme is shown — so the initial bundle does
// not carry them. When a real deploy exists, move these to static files
// and keep the same ids. The inline SVG scene (src/scenes.jsx) remains
// the fallback while loading, on failure, and as an explicit choice.

export const DESIGNER_ART = {
  'devil-pact': [
    { id: 'devil-pact-1', label: 'Pact chamber', desc: 'Gothic chamber, pact seal and imp' },
    { id: 'devil-pact-2', label: 'Horned shadow', desc: 'Horned silhouette, imp by the seal' },
    { id: 'devil-pact-3', label: 'The kneeling imp', desc: 'Horned demon over a kneeling imp and glowing seal' },
    // Default: Divit's most praised ("ya tho aur accha hai") and the
    // calmest centre for note text.
    { id: 'devil-pact-4', label: 'The handshake', desc: 'Hooded figure shaking a clawed shadow hand over a burning contract', isDefault: true },
  ],
  'monarch-domain': [
    { id: 'monarch-domain-3', label: 'Throne of lightning', desc: 'Hooded sovereign on a dark throne, kneeling shadow soldiers' },
    // Default: praised ("mast"); dark calm centre under the portal.
    { id: 'monarch-domain-4', label: 'The gate', desc: 'Cloaked king facing a glowing blue portal', isDefault: true },
  ],
  'crimson-samurai': [
    { id: 'crimson-samurai-3', label: 'Blood moon ronin', desc: 'Ronin under falling maple and a blood-red moon' },
    // Default: both were "best"; option 4's centre is calmer/darker
    // behind text than option 3's bright red moon.
    { id: 'crimson-samurai-4', label: 'Kneeling at the gate', desc: 'Armoured samurai kneeling with planted katana before a shrine gate', isDefault: true },
  ],
};

// Explicit "use the drawn SVG scene instead of an image" choice.
export const SCENE_ART_ID = 'scene';

export function artForTheme(themeId) {
  return DESIGNER_ART[themeId] || [];
}
export function hasDesignerArt(themeId) {
  return artForTheme(themeId).length > 0;
}
export function isDesignerArtId(themeId, artId) {
  return artId === SCENE_ART_ID
    ? hasDesignerArt(themeId)
    : artForTheme(themeId).some((a) => a.id === artId);
}
export function defaultArtId(themeId) {
  const list = artForTheme(themeId);
  return (list.find((a) => a.isDefault) || list[0])?.id || null;
}
// Resolve a stored choice to an art id, or null for the SVG scene
// (explicit scene choice, unknown theme, or no approved art).
export function resolveArtId(themeId, artId) {
  if (!hasDesignerArt(themeId) || artId === SCENE_ART_ID) return null;
  return isDesignerArtId(themeId, artId) ? artId : defaultArtId(themeId);
}

const LOADERS = {
  'devil-pact': () => import('./designerArt/devil-pact.js'),
  'monarch-domain': () => import('./designerArt/monarch-domain.js'),
  'crimson-samurai': () => import('./designerArt/crimson-samurai.js'),
};
const cache = new Map();
// Lazily load a theme's embedded images: resolves to { artId: dataUrl },
// or {} for themes without approved art / on any load failure (callers
// then keep showing the SVG scene — never a broken background).
export function loadDesignerArt(themeId) {
  if (!LOADERS[themeId]) return Promise.resolve({});
  if (!cache.has(themeId)) {
    cache.set(themeId, LOADERS[themeId]()
      .then((m) => m.default || {})
      .catch(() => { cache.delete(themeId); return {}; }));
  }
  return cache.get(themeId);
}
