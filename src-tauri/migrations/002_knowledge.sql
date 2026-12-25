-- Conocimiento conectado: enlaces, etiquetas en línea, archivos y búsqueda.
CREATE TABLE links (
  source_id TEXT NOT NULL REFERENCES notes(id) ON DELETE CASCADE,
  target TEXT NOT NULL,
  target_key TEXT NOT NULL,
  base_key TEXT NOT NULL,
  PRIMARY KEY(source_id, target_key)
);
CREATE INDEX idx_links_target ON links(target_key);
CREATE INDEX idx_links_base ON links(base_key);

ALTER TABLE note_tags ADD COLUMN inline INTEGER NOT NULL DEFAULT 0 CHECK(inline IN (0, 1));

CREATE TABLE attachments (
  id TEXT PRIMARY KEY NOT NULL,
  owner_id TEXT NOT NULL,
  owner_kind TEXT NOT NULL CHECK(owner_kind IN ('note', 'course')),
  file_name TEXT NOT NULL,
  relative_path TEXT NOT NULL UNIQUE,
  mime_type TEXT NOT NULL,
  size INTEGER NOT NULL,
  text_content TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX idx_attachments_owner ON attachments(owner_id);

CREATE VIRTUAL TABLE notes_fts USING fts5(
  title, content, content='notes', content_rowid='rowid',
  tokenize='unicode61 remove_diacritics 2', prefix='2 3'
);
CREATE TRIGGER notes_fts_insert AFTER INSERT ON notes BEGIN
  INSERT INTO notes_fts(rowid, title, content) VALUES (new.rowid, new.title, new.content);
END;
CREATE TRIGGER notes_fts_delete AFTER DELETE ON notes BEGIN
  INSERT INTO notes_fts(notes_fts, rowid, title, content) VALUES ('delete', old.rowid, old.title, old.content);
END;
CREATE TRIGGER notes_fts_update AFTER UPDATE OF title, content ON notes BEGIN
  INSERT INTO notes_fts(notes_fts, rowid, title, content) VALUES ('delete', old.rowid, old.title, old.content);
  INSERT INTO notes_fts(rowid, title, content) VALUES (new.rowid, new.title, new.content);
END;

CREATE VIRTUAL TABLE attachments_fts USING fts5(
  file_name, text_content, content='attachments', content_rowid='rowid',
  tokenize='unicode61 remove_diacritics 2', prefix='2 3'
);
CREATE TRIGGER attachments_fts_insert AFTER INSERT ON attachments BEGIN
  INSERT INTO attachments_fts(rowid, file_name, text_content) VALUES (new.rowid, new.file_name, new.text_content);
END;
CREATE TRIGGER attachments_fts_delete AFTER DELETE ON attachments BEGIN
  INSERT INTO attachments_fts(attachments_fts, rowid, file_name, text_content) VALUES ('delete', old.rowid, old.file_name, old.text_content);
END;
CREATE TRIGGER attachments_fts_update AFTER UPDATE OF file_name, text_content ON attachments BEGIN
  INSERT INTO attachments_fts(attachments_fts, rowid, file_name, text_content) VALUES ('delete', old.rowid, old.file_name, old.text_content);
  INSERT INTO attachments_fts(rowid, file_name, text_content) VALUES (new.rowid, new.file_name, new.text_content);
END;

INSERT INTO notes_fts(notes_fts) VALUES ('rebuild');

INSERT INTO schema_migrations(version, applied_at)
VALUES (2, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));
