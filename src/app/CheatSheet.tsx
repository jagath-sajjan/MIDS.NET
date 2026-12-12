/* SPDX-FileCopyrightText: 2026 MIDS contributors */
/* SPDX-License-Identifier: GPL-3.0-only */
import { morse, nato } from '../codecs/index.ts';

type CheatSheetProps = {
  onClose: () => void;
};

const rows = Array.from('ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789').map((character) => ({
  character,
  morse: morse.encode(character),
  nato: /^[A-Z]$/.test(character) ? nato.encode(character) : '—',
}));

export function CheatSheet({ onClose }: CheatSheetProps) {
  return (
    <aside className="cheat-sheet" aria-labelledby="cheat-sheet-heading">
      <header className="cheat-sheet-header">
        <div>
          <span className="micro-label">REFERENCE / ITU + ICAO</span>
          <h2 id="cheat-sheet-heading">field cheat sheet</h2>
        </div>
        <button className="utility-button" onClick={onClose} type="button">
          CLOSE
        </button>
      </header>
      <div className="cheat-sheet-table-wrap">
        <table className="cheat-sheet-table">
          <thead>
            <tr>
              <th scope="col">CHAR</th>
              <th scope="col">MORSE</th>
              <th scope="col">NATO</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.character}>
                <th scope="row">{row.character}</th>
                <td>{row.morse}</td>
                <td>{row.nato}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="cheat-sheet-footnote">SPACE SEPARATES MARKS / SLASH SEPARATES WORDS</p>
    </aside>
  );
}
