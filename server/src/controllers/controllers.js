import { validateAuthInput, validateNoteInput, parseListQuery, parseTimestamp } from '../validation.js';
import { badRequest } from '../errors.js';

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res)).catch(next);

export function createControllers({ authService, notesService, repo, config, startedAt }) {
  const flagBody = (req) => {
    const body = req.body ?? {};
    if (typeof body !== 'object' || Array.isArray(body)) throw badRequest('Body must be a JSON object.');
    const unknown = Object.keys(body).filter((k) => !['value', 'clientUpdatedAt', 'baseVersion'].includes(k));
    if (unknown.length) throw badRequest(`Unknown field(s) in body: ${unknown.join(', ')}.`, { fields: unknown });
    if (body.value !== undefined && typeof body.value !== 'boolean') throw badRequest('"value" must be a boolean.', { field: 'value' });
    if (body.clientUpdatedAt !== undefined) {
      const ms = parseTimestamp(body.clientUpdatedAt);
      if (ms === undefined || ms === null) throw badRequest('"clientUpdatedAt" must be epoch ms or an ISO timestamp.', { field: 'clientUpdatedAt' });
      body.clientUpdatedAt = ms;
    }
    if (body.baseVersion !== undefined && (!Number.isInteger(body.baseVersion) || body.baseVersion < 1)) {
      throw badRequest('"baseVersion" must be a positive integer.', { field: 'baseVersion' });
    }
    return body;
  };
  return {
    health: wrap(async (req, res) => res.json({
      status: 'ok', service: 'quick-note-app-server', mode: repo.mode,
      uptimeSec: Math.round((Date.now() - startedAt) / 1000), serverTime: Date.now(),
    })),
    ready: wrap(async (req, res) => {
      const ready = await repo.ready();
      res.status(ready ? 200 : 503).json({
        status: ready ? 'ready' : 'not-ready', database: repo.mode, connected: ready, serverTime: Date.now(),
      });
    }),
    register: wrap(async (req, res) => res.status(201).json(await authService.register(validateAuthInput(req.body, { register: true })))),
    login: wrap(async (req, res) => res.json(await authService.login(validateAuthInput(req.body)))),
    refresh: wrap(async (req, res) => res.json(await authService.refresh(req.body?.refreshToken))),
    logout: wrap(async (req, res) => res.json(await authService.logout(req.user, req.body ?? {}))),
    me: wrap(async (req, res) => res.json({ user: await authService.me(req.user.id) })),

    createNote: wrap(async (req, res) => res.status(201).json({ note: await notesService.create(req.user.id, validateNoteInput(req.body)) })),
    listNotes: wrap(async (req, res) => res.json(await notesService.list(req.user.id, parseListQuery(req.query)))),
    getNote: wrap(async (req, res) => res.json({ note: await notesService.get(req.user.id, req.params.id) })),
    updateNote: wrap(async (req, res) => res.json({
      note: await notesService.update(req.user.id, req.params.id, validateNoteInput(req.body, { partial: true })),
    })),
    trashNote: wrap(async (req, res) => { flagBody(req); res.json({ note: await notesService.trash(req.user.id, req.params.id, req.body ?? {}) }); }),
    restoreNote: wrap(async (req, res) => { flagBody(req); res.json({ note: await notesService.restore(req.user.id, req.params.id, req.body ?? {}) }); }),
    pinNote: wrap(async (req, res) => { const b = flagBody(req); res.json({ note: await notesService.setFlag(req.user.id, req.params.id, 'pinned', b.value, b) }); }),
    archiveNote: wrap(async (req, res) => { const b = flagBody(req); res.json({ note: await notesService.setFlag(req.user.id, req.params.id, 'archived', b.value, b) }); }),
    deleteForever: wrap(async (req, res) => res.json(await notesService.deleteForever(req.user.id, req.params.id))),
    listTags: wrap(async (req, res) => res.json(await notesService.tags(req.user.id))),
    bulkSync: wrap(async (req, res) => res.json(await notesService.bulkSync(req.user.id, req.body))),
  };
}
