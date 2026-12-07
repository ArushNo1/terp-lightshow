import { Button, Modal, Notice } from "../components.jsx";

const steps = [
  {
    title: "Create and activate an event",
    text: "Select the 7 × 6 classroom, enter the event name, then activate it. Use the single event QR to invite the room.",
  },
  {
    title: "Build and preview a show",
    text: "Name a show and choose row sweep, column sweep, ripple, or snake. Use one output: flashlight or screen color. Adjust direction, step interval, pulse duration, and relevant color or origin settings.",
  },
  {
    title: "Set fixed UTC bounds",
    text: "Publish at least 2 minutes before start for standard events, or 15 seconds before start for the classroom demo. A noon classroom show must be published by 11:59:45 UTC.",
  },
  {
    title: "Publish the complete show",
    text: "All 42 timelines must be ready before publication enters the schedule. Published shows cannot be edited. Overlaps are rejected. A failed or late publish remains unpublished; create a new show if the draft is locked.",
  },
  {
    title: "Monitor participation",
    text: "Check how many seats have joined. Seat check-ins do not confirm phones are currently connected.",
  },
  {
    title: "Participant playback",
    text: "Participants select a seat. Phones cache the next two available seat timelines, keep the screen visible and device awake, start on UTC time, and turn off at the end. Downloaded shows can run offline; local Stop always belongs to the participant.",
  },
];

export default function WorkflowGuideModal({ onClose, onPreviewParticipant }) {
  return (
    <Modal title="Coordinator workflow" onClose={onClose} wide>
      <div className="guide-list">
        {steps.map((item, i) => (
          <div key={item.title}>
            <span>{i + 1}</span>
            <div>
              <h3>{item.title}</h3>
              <p>{item.text}</p>
            </div>
          </div>
        ))}
      </div>
      <Notice>
        The current page is a browser-only mockup. Backend compilation, static
        seat files, caching, device output, and live participation are not
        connected. Audio and coordinator-wide emergency Stop remain future work.
      </Notice>
      <Button onClick={onPreviewParticipant}>Preview participant flow</Button>
      <div className="reference-links">
        <a
          href="https://github.com/ArushNo1/terp-lightshow/blob/main/docs/DESIGN.md"
          target="_blank"
          rel="noreferrer"
        >
          Product direction
        </a>
      </div>
    </Modal>
  );
}
