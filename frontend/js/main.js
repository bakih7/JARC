// Small navigation menu for mobile screens.
const menuButton = document.querySelector('.menu-toggle');
const navigation = document.querySelector('.main-nav');

if (menuButton && navigation) {
  menuButton.addEventListener('click', () => {
    navigation.classList.toggle('open');
  });
}

function formatEmploymentType(type) {
  return String(type || 'full_time')
    .replaceAll('_', ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

async function loadFeaturedJobs() {
  const container = document.querySelector('#featured-jobs');
  if (!container || typeof apiRequest !== 'function') return;

  container.innerHTML = '<p class="muted">Loading featured jobs...</p>';

  try {
    const data = await apiRequest('/jobs');
    const jobs = (data.jobs || []).slice(0, 6);
    container.innerHTML = '';

    if (!jobs.length) {
      const empty = document.createElement('p');
      empty.className = 'muted';
      empty.textContent = 'No jobs have been posted by employers yet.';
      container.appendChild(empty);
      return;
    }

    const avatarVariants = ['', 'lavender', 'peach'];

    jobs.forEach((job, index) => {
      const card = document.createElement('article');
      card.className = 'job-card';

      const typeBadge = document.createElement('span');
      typeBadge.className = 'job-type';
      typeBadge.textContent = formatEmploymentType(job.employment_type);

      const avatar = document.createElement('div');
      const variant = avatarVariants[index % avatarVariants.length];
      avatar.className = variant ? `company-avatar ${variant}` : 'company-avatar';
      avatar.textContent = (job.company_name || 'J').trim().charAt(0).toUpperCase();

      const title = document.createElement('h3');
      title.textContent = job.title;

      const meta = document.createElement('p');
      meta.className = 'muted';
      meta.textContent = `${job.company_name || 'Employer'} · ${job.location || ''}`;

      const bottom = document.createElement('div');
      bottom.className = 'job-card-bottom';

      const salary = document.createElement('span');
      salary.textContent = job.salary_min
        ? `${job.currency || 'USD'} ${Number(job.salary_min).toLocaleString()}`
        : 'Open role';

      const link = document.createElement('a');
      link.href = `pages/jobs.html?title=${encodeURIComponent(job.title || '')}`;
      link.textContent = 'View →';

      bottom.append(salary, link);
      card.append(typeBadge, avatar, title, meta, bottom);
      container.appendChild(card);
    });
  } catch (error) {
    container.innerHTML = '';
    const msg = document.createElement('p');
    msg.className = 'muted';
    msg.textContent = 'Unable to load employer jobs right now.';
    container.appendChild(msg);
  }
}

loadFeaturedJobs();
