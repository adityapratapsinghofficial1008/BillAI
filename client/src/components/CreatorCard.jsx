import React from 'react';
import { Github, Linkedin, Globe, Mail } from 'lucide-react';

export default function CreatorCard() {
  return (
    <div className="creator-floating-card" role="contentinfo" aria-label="Project creator">
      <div className="creator-floating-text">
        <span className="creator-floating-label">Built by</span>
        <span className="creator-floating-name">Adityapratap Singh</span>
      </div>
      <div className="creator-floating-links">
        <a
          href="https://github.com/adityapratapsinghofficial1008"
          target="_blank"
          rel="noopener noreferrer"
          title="GitHub"
          aria-label="GitHub"
          className="creator-floating-link"
        >
          <Github size={14} />
        </a>
        <a
          href="https://www.linkedin.com/in/adityapratap-singh-443982383/"
          target="_blank"
          rel="noopener noreferrer"
          title="LinkedIn"
          aria-label="LinkedIn"
          className="creator-floating-link"
        >
          <Linkedin size={14} />
        </a>
        <a
          href="https://adityapratap-singh-portfolio.vercel.app/"
          target="_blank"
          rel="noopener noreferrer"
          title="Portfolio"
          aria-label="Portfolio"
          className="creator-floating-link"
        >
          <Globe size={14} />
        </a>
        <a
          href="mailto:adityapratapsingh1008@gmail.com"
          title="Email Adityapratap Singh"
          aria-label="Email"
          className="creator-floating-link"
        >
          <Mail size={14} />
        </a>
      </div>
    </div>
  );
}
