use super::{MediaInput, Prepared, Result, Store, recovery};
use crate::{ImportPreview, ImportResult, PreviewItem};
use std::{collections::HashMap, path::PathBuf};
use uuid::Uuid;

/// The desktop window owns a single review. Keep the same crash-recoverable
/// stage through confirmation so the bytes on screen are the bytes published.
pub struct ImportDraft {
    pub album: String,
    stage: recovery::Stage,
    ready: HashMap<String, Prepared>,
    preview: ImportPreview,
    failed: HashMap<PathBuf, MediaInput>,
    exports: Vec<tempfile::TempDir>,
}

impl ImportDraft {
    pub fn new(store: &mut Store, album: String) -> Result<Self> {
        Ok(Self {
            album,
            stage: recovery::Stage::create(&store.root, &mut store.db)?,
            ready: HashMap::new(),
            preview: ImportPreview::default(),
            failed: HashMap::new(),
            exports: Vec::new(),
        })
    }

    pub fn keep_for_retry(&mut self, dir: tempfile::TempDir) {
        if !self.failed.is_empty() {
            self.exports.push(dir);
        }
    }

    pub fn extend(
        &mut self,
        store: &Store,
        files: Vec<MediaInput>,
        retry: bool,
        unavailable: Option<u32>,
    ) -> Result<ImportPreview> {
        let mut existing = store.db.prepare(
            "SELECT EXISTS(SELECT 1 FROM photos p JOIN members m ON p.id=m.photo
                WHERE p.digest=?1 AND m.album=?2)",
        )?;
        let files = if retry {
            self.failed.values().cloned().collect()
        } else {
            files
        };
        if let Some(count) = unavailable {
            self.preview.unavailable = count;
        }
        self.preview.repeated.clear();
        for input in files {
            // Selecting the same unreadable file twice should still offer one retry.
            // Remove its pending error only after it has actually staged.
            let source = match &input {
                MediaInput::Photo(path) => path,
                MediaInput::Video { file, .. } => file,
                MediaInput::Live { still, .. } => still,
            }
            .clone();
            let prepared = input
                .clone()
                .validate()
                .map_err(Into::into)
                .and_then(|valid| valid.stage(self.stage.path()));
            let asset = match prepared {
                Ok(asset) => asset,
                Err(_) if unavailable.is_some() => {
                    self.preview.unavailable += 1;
                    continue;
                }
                Err(_) => {
                    self.failed.insert(source, input);
                    continue;
                }
            };
            self.failed.remove(&source);
            if self.ready.contains_key(&asset.digest) {
                self.preview.repeated.push(asset.digest);
                continue;
            }
            if !self.album.is_empty()
                && existing.query_row([&asset.digest, &self.album], |r| r.get::<_, bool>(0))?
            {
                self.preview.existing += 1;
                continue;
            }
            let kind = if asset.original_still.is_some() {
                "live"
            } else if asset.motion.is_some() {
                "video"
            } else {
                "photo"
            };
            self.preview.items.push(PreviewItem {
                id: asset.digest.clone(),
                url: Store::url(self.stage.path(), &asset.preview)?,
                kind: kind.to_owned(),
            });
            self.ready.insert(asset.digest.clone(), asset);
        }
        if self.failed.is_empty() {
            self.exports.clear();
        }
        self.preview.skipped = self.failed.len() as u32;
        Ok(self.preview.clone())
    }

    pub fn commit(
        &mut self,
        store: &mut Store,
        name: &str,
        ids: Vec<String>,
    ) -> Result<ImportResult> {
        if ids.is_empty() {
            return Err("请选择至少一项媒体".into());
        }
        let mut selected = Vec::with_capacity(ids.len());
        for id in ids {
            selected.push(self.ready.get(&id).ok_or("选择的媒体已失效")?.clone());
        }
        let (album_id, name) = if self.album.is_empty() {
            (Uuid::new_v4().to_string(), Some(Store::name(name)?))
        } else {
            (self.album.clone(), None)
        };
        let result = store.publish_media(
            &album_id,
            name,
            selected,
            &mut self.stage,
            Default::default(),
        )?;
        Ok(ImportResult {
            album_id,
            added: result.added,
            existing: result.existing + self.preview.existing,
            skipped: self.preview.skipped + self.preview.unavailable,
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    #[test]
    fn review_cancel_retry_and_commit_only_selected_bytes() -> Result<()> {
        let root = tempfile::tempdir()?;
        let mut store = Store::open(root.path().into())?;
        let file = root.path().join("photo.png");
        fs::write(&file, include_bytes!("../../../tests/fixtures/first.png"))?;
        let photo = || MediaInput::Photo(file.clone());
        let mut draft = ImportDraft::new(&mut store, String::new())?;
        let preview = draft.extend(&store, vec![photo()], false, None)?;
        assert!(std::path::Path::new(&preview.items[0].url).exists());
        assert!(draft.commit(&mut store, "Album", vec![]).is_err());
        drop(draft);
        assert!(!std::path::Path::new(&preview.items[0].url).exists());
        assert!(store.library()?.albums.is_empty());
        let mut draft = ImportDraft::new(&mut store, String::new())?;
        let missing = root.path().join("missing.png");
        let preview = draft.extend(
            &store,
            vec![photo(), photo(), MediaInput::Photo(missing.clone())],
            false,
            None,
        )?;
        assert_eq!(
            (preview.items.len(), preview.repeated.len(), preview.skipped),
            (1, 1, 1)
        );
        let repeated = draft.extend(
            &store,
            vec![MediaInput::Photo(missing.clone())],
            false,
            None,
        )?;
        assert_eq!(repeated.skipped, 1);
        // A retry can read the file now but still fail to stage it.
        fs::write(&missing, include_bytes!("../../../video-placeholder.png"))?;
        let media = draft.stage.path().join("media");
        let backup = draft.stage.path().join("backup");
        fs::rename(&media, &backup)?;
        assert_eq!(draft.extend(&store, vec![], true, None)?.skipped, 1);
        fs::rename(&backup, &media)?;
        let preview = draft.extend(&store, vec![], true, None)?;
        assert_eq!(
            (preview.items.len(), preview.existing, preview.skipped),
            (2, 0, 0)
        );
        fs::remove_file(&missing)?;
        let mut store = Store::open(root.path().into())?;
        let result = draft.commit(&mut store, "Album", vec![preview.items[1].id.clone()])?;
        assert_eq!(result.added, 1);
        assert_eq!(store.library()?.photos.len(), 1);
        let mut draft = ImportDraft::new(&mut store, result.album_id)?;
        fs::write(&missing, include_bytes!("../../../video-placeholder.png"))?;
        let preview = draft.extend(
            &store,
            vec![MediaInput::Photo(missing), photo()],
            false,
            None,
        )?;
        assert_eq!((preview.items.len(), preview.existing), (1, 1));
        assert_eq!(
            draft
                .commit(&mut store, "", vec![preview.items[0].id.clone()])?
                .added,
            1
        );
        assert_eq!(store.library()?.albums[0].photo_ids.len(), 2);
        Ok(())
    }
}
