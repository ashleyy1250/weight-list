import React, { useEffect, useRef, useState } from 'react';
import { useApp, Icon } from './ui.jsx';
import { compressImage, putMedia, getMedia, deleteMedia } from '../lib/media.js';
import { uid } from '../lib/util.js';

export function youtubeId(url) {
  try {
    const u = new URL(url);
    if (u.hostname.includes('youtu.be')) return u.pathname.slice(1).split('/')[0] || null;
    if (u.hostname.includes('youtube.com')) {
      if (u.pathname.startsWith('/shorts/') || u.pathname.startsWith('/embed/')) return u.pathname.split('/')[2] || null;
      return u.searchParams.get('v');
    }
  } catch { /* not a URL */ }
  return null;
}

export function MediaView({ mediaId, kind, className }) {
  const [url, setUrl] = useState(null);
  useEffect(() => {
    let u;
    let alive = true;
    getMedia(mediaId).then((rec) => {
      if (rec?.blob && alive) { u = URL.createObjectURL(rec.blob); setUrl(u); }
    });
    return () => { alive = false; if (u) URL.revokeObjectURL(u); };
  }, [mediaId]);
  if (!url) return <div className={`media-ph ${className || ''}`}>Loading…</div>;
  return kind === 'photo' ? <img src={url} alt="" className={className} /> : <video src={url} controls playsInline className={className} />;
}

export default function References({ ex }) {
  const { state, actions } = useApp();
  const refs = state.refs[ex.id] || [];
  const [link, setLink] = useState('');
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState('');
  const photoIn = useRef();
  const videoIn = useRef();

  const addLink = () => {
    let url = link.trim();
    if (!url) return;
    if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
    actions.addRef(ex.id, { kind: youtubeId(url) ? 'youtube' : 'link', url, title: title.trim() });
    setLink('');
    setTitle('');
  };
  const addFile = async (file, kind) => {
    if (!file) return;
    if (kind === 'video' && file.size > 80 * 1024 * 1024) {
      setBusy('That clip is over 80 MB. Trim it or use a YouTube link instead.');
      return;
    }
    setBusy(kind === 'photo' ? 'Compressing photo…' : 'Saving clip…');
    const blob = kind === 'photo' ? await compressImage(file) : file;
    const mediaId = uid('m');
    await putMedia({ id: mediaId, blob, type: blob.type, kind, exId: ex.id, createdAt: Date.now() });
    actions.addRef(ex.id, { kind, mediaId, title: file.name });
    setBusy('');
  };
  const remove = async (r) => {
    if (r.mediaId) await deleteMedia(r.mediaId).catch(() => {});
    actions.removeRef(ex.id, r.id);
  };

  return (
    <div className="refs">
      <a className="ref-row default" href={ex.youtube} target="_blank" rel="noreferrer">
        <Icon name="play" size={18} /> <span>Search YouTube for “{ex.name}” form videos</span>
      </a>
      {refs.map((r) => (
        <div key={r.id} className="ref-item">
          {r.kind === 'youtube' && (
            <div className="embed">
              <iframe src={`https://www.youtube-nocookie.com/embed/${youtubeId(r.url)}`} title={r.title || 'YouTube video'} allow="accelerometer; encrypted-media; gyroscope; picture-in-picture" allowFullScreen loading="lazy" />
            </div>
          )}
          {r.kind === 'link' && (
            <a className="ref-row" href={r.url} target="_blank" rel="noreferrer"><Icon name="link" size={18} /> <span>{r.title || r.url}</span></a>
          )}
          {(r.kind === 'photo' || r.kind === 'video') && <MediaView mediaId={r.mediaId} kind={r.kind} className="ref-media" />}
          <div className="ref-meta">
            <small>{r.kind === 'youtube' ? r.title || 'YouTube' : r.kind === 'link' ? 'Link' : r.title || r.kind}</small>
            <button className="icon-btn" onClick={() => remove(r)} aria-label="Remove reference"><Icon name="trash" size={16} /></button>
          </div>
        </div>
      ))}
      <div className="add-ref">
        <input placeholder="Paste a YouTube, Instagram or article link" value={link} onChange={(e) => setLink(e.target.value)} />
        <input placeholder="Label (optional)" value={title} onChange={(e) => setTitle(e.target.value)} />
        <div className="row gap wrap">
          <button className="btn small primary" onClick={addLink} disabled={!link.trim()}><Icon name="link" size={16} /> Add link</button>
          <button className="btn small ghost" onClick={() => photoIn.current.click()}><Icon name="photo" size={16} /> Photo</button>
          <button className="btn small ghost" onClick={() => videoIn.current.click()}><Icon name="video" size={16} /> Video clip</button>
        </div>
        <input ref={photoIn} type="file" accept="image/*" hidden onChange={(e) => { addFile(e.target.files[0], 'photo'); e.target.value = ''; }} />
        <input ref={videoIn} type="file" accept="video/*" hidden onChange={(e) => { addFile(e.target.files[0], 'video'); e.target.value = ''; }} />
        {busy && <small className="muted">{busy}</small>}
        <small className="muted">Photos and clips are stored only on this device (IndexedDB).</small>
      </div>
    </div>
  );
}
