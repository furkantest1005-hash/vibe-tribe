// Store a validated room PNG as an asset on the owner's newest draft (opening a new draft if needed).
import fs from 'node:fs';
import path from 'node:path';
import { validateRoomPng } from './png.mjs';
import { bad } from './http.mjs';
import { updateDraft, getVersionForOwner, logActivity } from './rooms.mjs';

export function saveRoomPng(db, cfg, user, roomRef, buf, source, actor) {
  const v = validateRoomPng(buf);
  if (!v.ok) throw bad('PNG rejected', { errors: v.errors, warnings: v.warnings, report: v.report });
  // Ensure there is an editable draft: an empty patch opens a new draft version when the newest is approved/submitted.
  const d = updateDraft(db, user, roomRef, {}, source === 'web_editor' ? 'png_upload' : source, actor);
  const { version } = getVersionForOwner(db, user, d.room_id, d.version);
  const dir = path.join(cfg.uploadDir, String(d.room_id));
  fs.mkdirSync(dir, { recursive: true });
  const file = `v${version.number}-${v.report.sha256.slice(0, 12)}.png`;
  fs.writeFileSync(path.join(dir, file), buf);
  db.prepare("UPDATE room_versions SET source = 'png_upload' WHERE id = ? AND status = 'draft'").run(version.id);
  db.prepare("INSERT INTO room_assets (version_id, kind, path, width, height, bytes, sha256, report_json) VALUES (?, 'room_png', ?, ?, ?, ?, ?, ?)")
    .run(version.id, `${d.room_id}/${file}`, v.report.width, v.report.height, buf.length, v.report.sha256, JSON.stringify({ ...v.report, warnings: v.warnings }));
  logActivity(db, user.id, actor, 'room.png_uploaded', { room_id: d.room_id, version: version.number, bytes: buf.length });
  return { room_id: d.room_id, slug: d.slug, version: version.number, status: 'draft', public_version_unchanged: true, image_url: `/uploads/${d.room_id}/${file}`, report: v.report, warnings: v.warnings };
}
