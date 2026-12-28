let tree;
try { tree = (await import('../../shared/tree.js')).TREE; } catch (e) {
  // Nur bei fehlender Datei ausweichen; ein kaputter Baum soll laut scheitern.
  if (e.code !== 'ERR_MODULE_NOT_FOUND') throw e;
  console.warn('shared/tree.js fehlt, nutze Ersatzbaum.');
  tree = (await import('./stubTree.js')).TREE;
}
export const TREE = tree;
