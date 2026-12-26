// Small helpers for the admin. Every page works without them.
document.addEventListener('submit', (event) => {
  const form = event.target;
  const question = form.getAttribute('data-confirm');
  if (question && !window.confirm(question)) event.preventDefault();
});
// Move focus to the list of problems after a failed save.
const problems = document.getElementById('problems');
if (problems) problems.focus();
