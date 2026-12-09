import { useRef, useState } from 'react';

export default function Dropzone({ onFiles, onPasteText, onLoadSample, dragging }) {
  const inputRef = useRef(null);
  const [pasting, setPasting] = useState(false);
  const [text, setText] = useState('');

  return (
    <section className={`dropzone ${dragging ? 'is-dragging' : ''}`}>
      <div className="dropzone-inner">
        <div className="dropzone-icon" aria-hidden="true">
          <svg width="40" height="40" viewBox="0 0 24 24">
            <path d="M12 16V4m0 0L7 9m5-5l5 5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M4 15v3a2 2 0 002 2h12a2 2 0 002-2v-3" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
        </div>
        <h2>Drop your CSV here</h2>
        <p className="muted">
          Comma, semicolon, tab or pipe separated. Quoted fields, commas inside a field and line breaks inside a
          field are fine.
        </p>
        <div className="row">
          <button className="btn primary" type="button" onClick={() => inputRef.current && inputRef.current.click()}>
            Choose a file
          </button>
          <button className="btn" type="button" onClick={() => setPasting((open) => !open)}>
            Paste CSV text
          </button>
          <button className="btn ghost" type="button" onClick={onLoadSample}>
            Load the sample file
          </button>
        </div>
        <p className="muted small dropzone-hint">
          First time here? The sample file is a real messy export: duplicates, mixed dates, currency symbols and
          empty cells.
        </p>
        <input
          ref={inputRef}
          type="file"
          accept=".csv,.txt,text/csv,text/plain"
          hidden
          onChange={(event) => {
            onFiles(event.target.files);
            event.target.value = '';
          }}
        />

        {pasting && (
          <div className="paste">
            <label htmlFor="paste-area">Paste your CSV</label>
            <textarea
              id="paste-area"
              rows={8}
              spellCheck={false}
              value={text}
              onChange={(event) => setText(event.target.value)}
              placeholder={'order_id,date,total\n1001,12/01/2026,"EGP 1,299.00"'}
            />
            <div className="row">
              <button className="btn primary" type="button" disabled={!text.trim()} onClick={() => onPasteText(text)}>
                Clean this text
              </button>
              <button className="btn ghost" type="button" onClick={() => setPasting(false)}>
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
