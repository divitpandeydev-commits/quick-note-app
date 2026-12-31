import express from 'express';

export function notesRoutes(c, { requireAuth }) {
  const r = express.Router();
  r.use(requireAuth);
  r.post('/sync', c.bulkSync);       // before /:id so "sync" is not an id
  r.get('/tags', c.listTags);
  r.post('/', c.createNote);
  r.get('/', c.listNotes);           // list, or delta sync with ?since=
  r.get('/:id', c.getNote);
  r.patch('/:id', c.updateNote);
  r.delete('/:id', c.trashNote);     // soft delete -> trash
  r.post('/:id/restore', c.restoreNote);
  r.post('/:id/pin', c.pinNote);
  r.post('/:id/archive', c.archiveNote);
  r.delete('/:id/permanent', c.deleteForever);
  return r;
}
