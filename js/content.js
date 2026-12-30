// ---------------------------------------------------------------------------
// All portfolio copy lives here. Edit this file to update the site.
// Source of truth: resume-RimMazgout-.pdf
// ---------------------------------------------------------------------------

export const profile = {
  name: 'Rim Mazgout',
  headline: 'Engineering student in Digital Transformation & AI',
  greeting: 'Hello, I’m Rim Mazgout',
  intro:
    'I’m a fifth-year Digital Transformation & Artificial Intelligence engineering student at ENSA Al Hoceima, Morocco, and I’m looking for a final-year project (PFE) internship.',
  summary:
    'Fifth-year Digital Transformation and Artificial Intelligence engineering student with experience in machine learning, data analysis, full-stack development, DevOps, and intelligent systems. Seeking a final-year project (PFE) internship to apply technical skills to real-world AI and industrial challenges.',
  availability: 'Available for a final-year project (PFE) internship',
  strengths: [
    'Machine learning',
    'Data analysis',
    'Full-stack development',
    'DevOps & cloud',
    'Computer vision',
    'Intelligent systems',
  ],
  location: 'Al Hoceima, Morocco',
  email: 'rimmazgout204@gmail.com',
  phone: '+212 682 036 642',
  phoneHref: '+212682036642',
  // The CV lists LinkedIn as “Rim Mazgout” without a URL.
  // Paste the full profile URL here (e.g. 'https://www.linkedin.com/in/...') to make it a link.
  linkedin: { label: 'Rim Mazgout', url: '' },
  github: { label: 'github.com/RimMazgout', url: 'https://github.com/RimMazgout' },
  // The CV mentions a portfolio without a URL. Add it here if you want it shown.
  portfolioUrl: '',
  cvFile: 'resume-RimMazgout-.pdf',
  cvDownloadName: 'Rim-Mazgout-CV.pdf',
  // Rim's character, cut out from "Capture d'écran 2026-12-29 134053.png"
  character: 'assets/img/rim-character.webp',
  aboutPhoto: 'assets/img/rim-about-photo.png',
};

export const education = [
  {
    title: 'Digital Transformation & Artificial Intelligence Engineering',
    place: 'ENSA Al Hoceima',
    dates: 'Sep 2024 – Present',
  },
  {
    title: 'Preparatory Cycle for Engineering Studies',
    place: 'ENSA Al Hoceima',
    dates: 'Sep 2022 – Aug 2024',
  },
  {
    title: 'Baccalaureate in Physics and Chemistry',
    place: 'Hassan Dakhil High School',
    dates: 'Sep 2021 – Jul 2022',
  },
];

export const experience = [
  {
    role: 'Data & Machine Learning Intern',
    org: 'OCP Group',
    place: 'El Jadida',
    dates: 'Jul 2026 – Sep 2026',
    project: 'Predictive Maintenance of Industrial Equipment using Machine Learning',
    points: [
      'Processed and analyzed Yokogawa Exaquantum SCADA sensor data using Python, pandas, and NumPy.',
      'Implemented Isolation Forest and Local Outlier Factor (LOF) for unsupervised anomaly detection.',
      'Applied feature engineering, StandardScaler, and Matplotlib to identify abnormal equipment behavior.',
    ],
  },
  {
    role: 'IT Intern',
    org: 'SDL Majal Berkane',
    place: 'Berkane',
    dates: 'Jul 2025 – Aug 2025',
    points: [
      'Developed an employee attendance management web module with a Laravel backend and MySQL database.',
      'Built a responsive HTML/CSS/JavaScript interface, HR dashboards, and QR code attendance tracking.',
    ],
  },
];

export const hackathon = {
  event: 'NASA Space Apps Challenge 2026',
  project: 'THE THIRD EYE',
  place: 'Tangier',
  dates: 'Oct 2026',
  challenge: 'Harmonization of MODIS and VIIRS Hot Spots · Team of 5',
  points: [
    'Developed a web platform in 48 hours to visualize approximately 22 years of NASA satellite wildfire data, with interactive global mapping and a focus on Northern Morocco.',
    'Contributed to the integration and harmonization of MODIS and VIIRS hotspot data in a team-based solution.',
  ],
};

// `url` stays empty unless a real link exists. Empty = no link is shown.
// `motif` selects the procedural artwork in js/art.js.
export const projects = [
  {
    id: 'cloud',
    title: 'Cloud Migration & Cost Optimization',
    subtitle: 'DevOps automation, Infrastructure as Code and FinOps',
    category: 'DevOps · Cloud',
    motif: 'cloud',
    accent: '#3f7fd6',
    summary:
      'An end-to-end cloud migration on Azure, automated with Terraform and Docker Compose, with CI, security scanning, monitoring and a FinOps module.',
    contributions: [
      'Provisioned an Azure Ubuntu VM and 7 resources with Terraform and cloud-init.',
      'Ran Flask, PostgreSQL, Prometheus and Grafana as 4 Docker Compose containers.',
      'Built a GitHub Actions CI pipeline: 24 Pytest tests, Docker Buildx build and Trivy image scan.',
      'Added a FinOps module with cost estimates, recommendations and Isolation Forest anomaly detection on CPU/RAM metrics.',
    ],
    stack: ['Terraform', 'Azure', 'Docker Compose', 'Flask', 'PostgreSQL', 'GitHub Actions', 'Trivy', 'Prometheus', 'Grafana', 'scikit-learn', 'FinOps'],
    url: '',
  },
  {
    id: 'restaurant',
    title: 'Agentic Restaurant Assistant',
    subtitle: 'Table occupancy detection, service alerts and rush-hour prediction',
    category: 'AI · Computer vision',
    motif: 'restaurant',
    accent: '#c8553d',
    summary:
      'An AI assistant that detects table occupancy, raises service alerts and predicts rush hours using deep learning.',
    contributions: [
      'Designed the assistant’s table occupancy detection, service alerts and rush-hour prediction.',
      'Built with Python 3.11 and FastAPI, using PyTorch, OpenCV and scikit-learn, tested with pytest.',
    ],
    stack: ['Python 3.11', 'FastAPI', 'PyTorch', 'OpenCV', 'scikit-learn', 'pytest'],
    url: '',
  },
  {
    id: 'chatbot',
    title: 'Software Engineering Chatbot',
    subtitle: 'Deep learning',
    category: 'NLP · LLMs',
    motif: 'chat',
    accent: '#7a5bc4',
    summary:
      'A domain-focused chatbot that answers software engineering questions and supports technical tasks.',
    contributions: ['Developed the chatbot using PaLM, LLaMA and OpenAI Codex.'],
    stack: ['PaLM', 'LLaMA', 'OpenAI Codex'],
    url: '',
  },
  {
    id: 'attendy',
    title: 'ATTENDY',
    subtitle: 'Facial recognition attendance system',
    category: 'Computer vision',
    motif: 'face',
    accent: '#2f9c8f',
    summary:
      'A facial-recognition attendance application with chatbot integration, data management and CSV export.',
    contributions: [
      'Built the facial-recognition attendance flow with TensorFlow, OpenCV and dlib.',
      'Added chatbot integration, data management with MySQL, a Tkinter interface and CSV export.',
    ],
    stack: ['Python', 'TensorFlow', 'OpenCV', 'Tkinter', 'dlib', 'MySQL'],
    url: '',
  },
  {
    id: 'water',
    title: 'Water Level Monitoring System',
    subtitle: 'IoT / Cloud',
    category: 'IoT · Cloud',
    motif: 'water',
    accent: '#1f8fc2',
    summary:
      'A real-time water-level monitoring solution with a cloud dashboard and automated alerts.',
    contributions: ['Designed the real-time monitoring flow, the cloud dashboard on Microsoft Azure and the automated alerts.'],
    stack: ['Python', 'Flask', 'Microsoft Azure', 'JavaScript', 'Tailwind CSS'],
    url: '',
  },
  {
    id: 'jobs',
    title: 'Intelligent Job Matching Platform',
    subtitle: 'Data / NLP',
    category: 'Data · NLP',
    motif: 'jobs',
    accent: '#d08a2c',
    summary:
      'A data platform that collects and analyzes job listings, extracts skills with NLP and presents insights in Power BI.',
    contributions: [
      'Collected and analyzed job listings.',
      'Extracted skills with NLP.',
      'Built a Power BI insights dashboard.',
    ],
    stack: ['Python', 'Azure', 'Airflow', 'SQL', 'NLP', 'Power BI'],
    url: '',
  },
  {
    id: 'pfe',
    title: 'PFE Defense Scheduling Management System',
    subtitle: 'Spring / J2EE',
    category: 'Software engineering',
    motif: 'calendar',
    accent: '#8c2f45',
    summary:
      'An application that automates final-year project defense scheduling from Excel imports, under allocation constraints.',
    contributions: ['Automated defense scheduling with Excel imports, allocation constraints and Excel/PDF outputs.'],
    stack: ['Spring', 'Java EE', 'Excel processing', 'PDF generation'],
    url: '',
  },
];

export const skills = [
  { group: 'Programming', items: ['Java', 'Python', 'JavaScript', 'SQL', 'Laravel', 'Java EE', 'Node.js', 'HTML', 'CSS'] },
  { group: 'AI & Data', items: ['Machine Learning', 'Deep Learning', 'NLP', 'Computer Vision', 'Anomaly Detection', 'Big Data', 'Power BI', 'PyTorch', 'scikit-learn'] },
  { group: 'DevOps & Cloud', items: ['Docker', 'Docker Compose', 'Terraform', 'Azure', 'GitHub Actions', 'CI/CD', 'Prometheus', 'Grafana', 'Trivy', 'FinOps'] },
  { group: 'Systems & Tools', items: ['MySQL', 'PostgreSQL', 'Flask', 'FastAPI', 'Git', 'Databases', 'UML'] },
  { group: 'Core knowledge', items: ['Data Structures', 'Algorithms', 'Software Engineering', 'Cybersecurity', 'IT Project Management'] },
  { group: 'Soft skills', items: ['Problem Solving', 'Communication', 'Time Management', 'Teamwork'] },
];

export const languages = [
  { name: 'Arabic', level: 'Native' },
  { name: 'French', level: 'Professional working proficiency' },
  { name: 'English', level: 'Professional working proficiency' },
];
