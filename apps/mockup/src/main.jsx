import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';

const sections = [
  { name: 'Section 1', points: '35,25 125,25 160,110 100,145 35,100' },
  { name: 'Section 2', points: '140,25 260,25 260,100 165,100' },
  { name: 'Section 3', points: '275,25 365,25 365,100 300,145 240,110' },
  { name: 'Section 4', points: '35,115 100,155 100,225 35,225' },
  { name: 'Section 5', points: '35,240 100,240 100,310 35,310' },
  { name: 'Section 6', points: '35,325 100,325 125,385 35,405' },
  { name: 'Section 7', points: '365,115 300,155 300,225 365,225' },
  { name: 'Section 8', points: '365,240 300,240 300,310 365,310' },
  { name: 'Section 9', points: '365,325 300,325 275,385 365,405' },
  { name: 'Student section', points: '135,390 265,390 275,440 125,440' },
];

function App() {
  const [page, setPage] = useState('welcome');
  const [section, setSection] = useState('');
  const [seat, setSeat] = useState('');
  const [spot, setSpot] = useState(null);
  const hasSeat = Boolean(seat.trim() || spot);

  function selectSection(name) {
    if (name !== section) {
      setSeat('');
      setSpot(null);
    }
    setSection(name);
    setPage('seat');
  }

  function selectSpot(event) {
    const bounds = event.currentTarget.getBoundingClientRect();
    setSpot({
      x: (event.clientX - bounds.left) / bounds.width * 100,
      y: (event.clientY - bounds.top) / bounds.height * 100,
    });
    setSeat('');
  }

  function submitSeat(event) {
    event.preventDefault();
    if (hasSeat) setPage('show');
  }

  return (
    <div className="app">
      <header className="header">
        <span>Terrapin Light Show</span>
        <span className="logo" aria-label="Turtle">🐢</span>
      </header>
      {page === 'welcome' && (
        <main className="welcome">
          <div>
            <h1>Hey Terrapin!</h1>
            <p>Preview the fan experience for the Terrapin Light Show.</p>
            <p>Enter your seat number or select your approximate location on the seating chart.</p>
          </div>
          <button className="large-button" onClick={() => setPage('stadium')}>
            Select seat <span>→</span>
          </button>
        </main>
      )}
      {page === 'stadium' && (
        <main className="map-page">
          <h1>Choose your section</h1>
          <p className="page-description">Tap the area where you’re sitting.</p>
          <svg className="stadium-map" viewBox="0 0 400 460" aria-label="Choose a stadium section">
            <rect x="5" y="5" width="390" height="450" fill="white" stroke="black" strokeWidth="2" />
            <rect x="112" y="115" width="176" height="255" rx="22" fill="white" stroke="black" strokeWidth="2" />
            {sections.map(({ name, points }) => (
              <g
                key={name}
                role="button"
                tabIndex={0}
                aria-label={name}
                onClick={() => selectSection(name)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    selectSection(name);
                  }
                }}
              >
                <polygon className="section" points={points} />
                {name === 'Student section' && (
                  <text x="200" y="410" textAnchor="middle">
                    <tspan x="200">Student</tspan><tspan x="200" dy="17">section</tspan>
                  </text>
                )}
              </g>
            ))}
          </svg>
          <button className="back-button" onClick={() => setPage('welcome')}>Back</button>
        </main>
      )}
      {page === 'seat' && (
        <main className="seat-page">
          <p className="instruction">Use seat number or click on approximate location within section.</p>
          <form className="seat-form" id="seat-form" onSubmit={submitSeat}>
            <label htmlFor="seat">Seat number <small>* found on back of your seat.</small></label>
            <div className="seat-form-row">
              <input
                id="seat"
                value={seat}
                onChange={(event) => {
                  setSeat(event.target.value);
                  setSpot(null);
                }}
              />
              <button type="submit" disabled={!hasSeat}>Choose!</button>
            </div>
          </form>
          <div className="divider" />
          <div className="section-label">{section} <span>· Tap where you’re sitting</span></div>
          <div
            className="seat-map"
            role="button"
            tabIndex={0}
            aria-label="Select an approximate location in the section; press Enter to select the center"
            onClick={selectSpot}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                setSpot({ x: 50, y: 50 });
                setSeat('');
              }
            }}
          >
            <div className="seat-blocks">{Array.from({ length: 6 }, (_, i) => <span key={i} />)}</div>
            <div className="seat-rows">{Array.from({ length: 5 }, (_, i) => <span key={i} />)}</div>
            {spot && <span className="seat-marker" style={{ left: `${spot.x}%`, top: `${spot.y}%` }} />}
          </div>
          <div className="seat-actions">
            <button className="back-button" onClick={() => setPage('stadium')}>Back</button>
            <button className="choose-button" type="submit" form="seat-form" disabled={!hasSeat}>Choose!</button>
          </div>
        </main>
      )}
      {page === 'show' && (
        <main className="show-page">
          <div className="notification">Notification banner</div>
          <div className="show-panels"><div>Live Chat</div><div>Sponsors!</div></div>
          <p className="show-heading">Activate current show.</p>
          <button className="show-button" disabled>UMD Flag</button>
          <p className="show-heading">USE TO DISTRACT!</p>
          <button className="show-button" disabled>Flashlight Distraction</button>
          <p className="preview-note">Show controls are not connected yet.</p>
          <button className="back-button" onClick={() => setPage('seat')}>Back</button>
        </main>
      )}
    </div>
  );
}

createRoot(document.getElementById('root')).render(<App />);
