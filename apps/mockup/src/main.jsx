import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';

function seatLabel(row, col) {
  return `Row ${row + 1}, seat ${col + 1}`;
}

function SeatChart({ section, seat, onSelect }) {
  return (
    <div className="chart" role="group" aria-label="Seating chart">
      <p className="screen">Front of room</p>
      <div className="rows">
        {Array.from({ length: section.rows }, (_, row) => (
          <div className="row" key={row}>
            <span className="row-label" aria-hidden="true">{row + 1}</span>
            {Array.from({ length: section.cols }, (_, col) => (
              <button
                className="seat"
                key={col}
                aria-label={seatLabel(row, col)}
                aria-pressed={seat?.row === row && seat?.col === col}
                onClick={() => onSelect({ row, col })}
              >
                {col + 1}
              </button>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

function App({ game }) {
  const [page, setPage] = useState('section');
  const [section, setSection] = useState(null);
  const [seat, setSeat] = useState(null);
  const heading = useRef(null);

  useEffect(() => {
    heading.current.focus();
  }, [page]);

  function selectSection(nextSection) {
    if (nextSection.id !== section?.id) setSeat(null);
    setSection(nextSection);
  }

  return (
    <>
      <Header />
      <main>
        <p className="context">{game.name}</p>
        {page === 'section' && (
          <>
            <h1 ref={heading} tabIndex={-1}>Choose your section</h1>
            <p className="description">Select the section where you’re sitting.</p>
            <div className="section-list" role="group" aria-label="Venue sections">
              {game.venue.sections.map((option) => (
                <button
                  className="section"
                  key={option.id}
                  aria-pressed={section?.id === option.id}
                  onClick={() => selectSection(option)}
                >
                  {option.name}
                </button>
              ))}
            </div>
            <div className="actions">
              <button className="primary" disabled={!section} onClick={() => setPage('seat')}>
                Continue
              </button>
            </div>
          </>
        )}
        {page === 'seat' && (
          <>
            <h1 ref={heading} tabIndex={-1}>Choose your seat</h1>
            <p className="description">{section.name}</p>
            <SeatChart section={section} seat={seat} onSelect={setSeat} />
            <p className="selection" aria-live="polite">
              {seat ? seatLabel(seat.row, seat.col) : 'Tap a seat to select it.'}
            </p>
            <div className="actions">
              <button onClick={() => setPage('section')}>Back</button>
              <button className="primary" disabled={!seat} onClick={() => setPage('confirmed')}>
                Choose
              </button>
            </div>
          </>
        )}
        {page === 'confirmed' && (
          <>
            <h1 ref={heading} tabIndex={-1}>Seat confirmed</h1>
            <p className="description">{section.name}</p>
            <p className="confirmation">{seatLabel(seat.row, seat.col)}</p>
            <button onClick={() => setPage('seat')}>Change seat</button>
          </>
        )}
      </main>
    </>
  );
}

function Header() {
  return <header className="header">Terrapin Light Show</header>;
}

const root = createRoot(document.getElementById('root'));

async function loadGame() {
  root.render(<><Header /><main><p role="status">Loading game…</p></main></>);

  try {
    const response = await fetch('./game.json');
    if (!response.ok) throw new Error('Game request failed');
    const game = await response.json();
    root.render(<App game={game} />);
  } catch {
    root.render(
      <>
        <Header />
        <main>
          <h1>Game unavailable</h1>
          <p className="description">The game could not be loaded.</p>
          <button onClick={loadGame}>Try again</button>
        </main>
      </>,
    );
  }
}

loadGame();
