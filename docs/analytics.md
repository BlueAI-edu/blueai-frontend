# Analytics

The website loads no third-party analytics or tracking scripts.

PostHog was removed in December 2026. It had been loading on every page, pupils' pages included, from an account the company could not manage.

## Before adding analytics again

Any analytics tool must meet all of these:

- The account is owned by the company (ops@blueai.education), not a personal account.
- It loads only after a teacher agrees in a cookie banner.
- It never loads on pupils' pages (joining, taking an assessment, viewing feedback).
- Session recording and IP address storage are switched off.
- It is added to the privacy policy and the list of providers before it goes live.
- The Content-Security-Policy in `public/index.html` is updated to allow only its hosts.

Most usage numbers (sign-ups, active teachers, assessments, scripts marked) can come from BlueAI's own database instead, with no outside service.
