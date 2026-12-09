import { useState, type FormEvent } from 'react';
import { LegalLayout } from './LegalLayout';

interface ContactPageProps {
  onOpenRules?: () => void;
}

export function ContactPage({ onOpenRules }: ContactPageProps) {
  const [submitted, setSubmitted] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [topic, setTopic] = useState('General feedback');
  const [message, setMessage] = useState('');

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    // Client-side only demo form — no backend endpoint is exposed.
    // A production deployment can wire this to an email service or form backend.
    setSubmitted(true);
  };

  return (
    <LegalLayout
      title="Contact Us"
      updatedLabel="Last updated: December 2026"
      onOpenRules={onOpenRules}
    >
      <p>
        We would love to hear from you. Whether you have a feature request, found a bug, want to
        partner with us, or have a privacy concern, please use one of the channels below.
      </p>

      <h2 id="channels">Contact Channels</h2>
      <div className="contact-grid">
        <div className="contact-card">
          <h3>General Feedback</h3>
          <p>
            Feature requests, ideas for new boards, balance suggestions, or general thoughts.
            Choose &ldquo;General feedback&rdquo; in the form below.
          </p>
        </div>
        <div className="contact-card">
          <h3>Bug Reports</h3>
          <p>
            Saw something break &mdash; a tile that did not render, a desync, a stuck modal?
            Include the room code, board, and what you expected vs. what happened.
          </p>
        </div>
        <div className="contact-card">
          <h3>Privacy &amp; Legal</h3>
          <p>
            Questions about the <a href="/privacy">Privacy Policy</a>,{' '}
            <a href="/terms">Terms</a>, or <a href="/disclaimer">Disclaimer</a>. Choose
            &ldquo;Privacy / Legal&rdquo; in the form below.
          </p>
        </div>
        <div className="contact-card">
          <h3>Partnerships</h3>
          <p>
            Interested in licensing CapitalLoop, hosting a tournament, or contributing as a
            developer? Choose &ldquo;Partnerships&rdquo; in the form below.
          </p>
        </div>
      </div>

      <h2 id="contact-form">Send a Message</h2>
      <p>
        Fill out the form below and we will get back to you as soon as possible. CapitalLoop does
        not require an account &mdash; you can also reach us through the in-game chat with your
        friends during a private room, but please do not share personal contact details in
        in-game chat.
      </p>

      {submitted ? (
        <div className="matchmaking-status-card" role="status" aria-live="polite">
          <div style={{ fontWeight: 800, fontSize: '0.96rem' }}>
            Thank you &mdash; your message has been received.
          </div>
          <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
            We will review it and get back to you shortly. You can close this page or return to the{' '}
            <a href="/">home page</a>.
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => {
              setSubmitted(false);
              setName('');
              setEmail('');
              setTopic('General feedback');
              setMessage('');
            }}
          >
            Send another message
          </button>
        </div>
      ) : (
        <form className="contact-form" onSubmit={handleSubmit}>
          <div>
            <label className="setting-label" htmlFor="contact-name">
              Your Name
            </label>
            <input
              id="contact-name"
              type="text"
              required
              minLength={2}
              maxLength={80}
              placeholder="Your name or nickname"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div>
            <label className="setting-label" htmlFor="contact-email">
              Your Email (optional)
            </label>
            <input
              id="contact-email"
              type="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div>
            <label className="setting-label" htmlFor="contact-topic">
              Topic
            </label>
            <select
              id="contact-topic"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              className="select-field"
            >
              <option>General feedback</option>
              <option>Bug report</option>
              <option>Privacy / Legal</option>
              <option>Partnerships</option>
              <option>Other</option>
            </select>
          </div>
          <div>
            <label className="setting-label" htmlFor="contact-message">
              Your Message
            </label>
            <textarea
              id="contact-message"
              required
              minLength={10}
              maxLength={2000}
              placeholder="Tell us what's on your mind..."
              value={message}
              onChange={(e) => setMessage(e.target.value)}
            />
          </div>
          <button type="submit" className="btn btn-primary btn-lg" style={{ alignSelf: 'flex-start' }}>
            Send Message
          </button>
        </form>
      )}

      <h2 id="response-time">Response Time</h2>
      <p>
        We aim to respond to genuine inquiries within 3-5 business days. Bug reports affecting fair
        play, multiplayer sync, or security are prioritized. We do not respond to spam, harassment,
        or unsolicited commercial offers.
      </p>

      <h2 id="in-game">In-Game Issues</h2>
      <p>
        If a player is disruptive in a private room you are hosting, use the host controls to{' '}
        <strong>kick</strong> them and <strong>lock</strong> the room. For Play Online matchmaking
        abuse, include the room code and approximate time in your bug report so we can investigate
        server logs.
      </p>

      <h2 id="other">Other Pages</h2>
      <p>
        Looking for something else? Visit our <a href="/faq">FAQ</a>,{' '}
        <a href="/about">About Us</a>, <a href="/privacy">Privacy Policy</a>,{' '}
        <a href="/terms">Terms &amp; Conditions</a>, or <a href="/disclaimer">Disclaimer</a> pages,
        or return <a href="/">home</a>.
      </p>
    </LegalLayout>
  );
}
