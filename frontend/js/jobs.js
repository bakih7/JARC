const resultsContainer = document.querySelector('#job-results');
const countLabel = document.querySelector('#job-count');
const params = new URLSearchParams(location.search);
const titleInput = document.querySelector('#title');
const locationInput = document.querySelector('#location');
const employmentInput = document.querySelector('#employment');
let activeCategory = params.get('category') || '';
if (titleInput) titleInput.value = params.get('title') || '';
if (locationInput) locationInput.value = params.get('location') || '';

function readableType(type) {
  return (type || 'full_time').replaceAll('_', ' ').replace(/\b\w/g, letter => letter.toUpperCase());
}

async function loadJobs() {
  resultsContainer.textContent = 'Loading jobs from JARC...';
  countLabel.textContent = '';
  const query = new URLSearchParams();
  if (titleInput.value.trim()) query.set('title', titleInput.value.trim());
  if (locationInput.value.trim()) query.set('location', locationInput.value.trim());
  if (employmentInput.value) query.set('employment_type', employmentInput.value);
  if (activeCategory) query.set('category', activeCategory);
  try {
    const data = await apiRequest(`/jobs?${query.toString()}`);
    const jobs = data.jobs || [];
    countLabel.textContent = `${jobs.length} found`;
    resultsContainer.innerHTML = '';
    if (!jobs.length) {
      resultsContainer.innerHTML = '<div class="empty-state">No jobs match your search yet. Try changing your filters.</div>';
      return;
    }
    jobs.forEach(job => {
      const card = document.createElement('article');
      card.className = 'job-result';
      const company = document.createElement('span');
      company.className = 'muted';
      company.textContent = job.company_name || 'Company';
      const heading = document.createElement('h3');
      heading.textContent = job.title;
      const details = document.createElement('p');
      details.textContent = job.description || 'Explore this opportunity and learn more about the role.';
      const meta = document.createElement('div');
      meta.className = 'result-meta';
      [job.location, readableType(job.employment_type), job.salary_min ? `${job.currency || 'USD'} ${job.salary_min}` : 'Salary not listed'].forEach(value => {
        const item = document.createElement('span'); item.textContent = value; meta.appendChild(item);
      });
      card.append(company, heading, details, meta);
      resultsContainer.appendChild(card);
    });
  } catch (error) {
    resultsContainer.innerHTML = '';
    const note = document.createElement('div');
    note.className = 'empty-state';
    note.textContent = `${error.message} Check that the backend is running and API_BASE_URL in js/api.js is correct.`;
    resultsContainer.appendChild(note);
    countLabel.textContent = 'Unavailable';
  }
}

document.querySelector('#search-button').addEventListener('click', () => {
  activeCategory = '';
  loadJobs();
});
loadJobs();
