// Everything the site says lives in this file.
// Edit text, links and numbers here; the 3D room and the desktop read from it.

export const person = {
  name: 'Carlton Subrata',
  tagline: 'Statistics and economics at UBC. I build data pipelines, models and web apps.',
  location: 'Vancouver, BC',
  email: 'carlton1305@gmail.com',
  github: 'https://github.com/carlton1305',
  linkedin: 'https://www.linkedin.com/in/carlton-subrata/',
  resumePdf: 'carlton-subrata-resume.pdf',
};

export const about = [
  'I study Statistics at the University of British Columbia, with a concentration in Economics. I expect to graduate in 2028.',
  'Most of my projects start with a question and a messy dataset: when New York takes cabs, which emails are scams, whether a pension makes people stop working. I take them from raw data to a model or dashboard, and I report the result even when the answer is "no effect".',
  'I also build for the web. In summer 2026 I was a full-stack developer on iEye, an eyewear store in PHP and MySQL.',
];

export const skills = [
  ['Languages', 'Python, R, SQL, Java, PHP, JavaScript'],
  ['Data engineering', 'Mage AI, BigQuery, Google Cloud Storage, Compute Engine'],
  ['Modelling', 'scikit-learn, TensorFlow/Keras, regression, causal inference'],
  ['Analysis', 'pandas, NumPy, Tableau, Jupyter'],
  ['Web', 'PHP, MySQL, HTML, CSS, Git'],
];

// kind: 'data' | 'web' | 'game'
// chart: name of a drawing in src/os/charts.js
// repo: leave out for private repositories
export const projects = [
  {
    id: 'uber',
    name: 'Uber data pipeline',
    kind: 'data',
    year: '2026',
    result: 'Raw New York trip records, cleaned and loaded into BigQuery by a pipeline that runs itself.',
    body: [
      'An end-to-end ETL pipeline for NYC Taxi and Limousine Commission trip data. Files land in Google Cloud Storage, Mage AI transforms them on a Compute Engine VM, and the tables load into BigQuery as a star schema.',
      'A Tableau dashboard reads the warehouse live. Pickups bottom out around 5 AM and peak between 1 and 2 PM, and most of them start in Manhattan.',
    ],
    did: [
      'Modelled the raw file as one fact table and seven dimensions',
      'Prototyped the transforms in pandas, then moved them into Mage with retries and validation',
      'Built the dashboard for hourly demand, vendor revenue and pickup location',
    ],
    tools: 'Python, pandas, Mage AI, Google Cloud Storage, Compute Engine, BigQuery, Tableau',
    images: [
      { src: 'img/uber-dashboard.webp', w: 1499, h: 1199, alt: 'Tableau dashboard with hourly pickups, revenue by vendor and a map of pickups by borough', caption: 'The Tableau dashboard' },
      { src: 'img/uber-star-schema.webp', w: 781, h: 681, alt: 'Star schema with a central fact table linked to seven dimension tables', caption: 'The star schema in BigQuery' },
    ],
    repo: 'https://github.com/carlton1305/Uber-Data-Engineering-Analysis',
  },
  {
    id: 'fraud',
    name: 'Email fraud detection',
    kind: 'data',
    year: '2026',
    result: 'A classifier that caught 97% of scam emails and wrongly flagged 2 real ones out of 1,349.',
    body: [
      'A text classifier that separates fraud from legitimate email. TF-IDF turns each message into weighted words and word pairs, and logistic regression with class weighting makes the call.',
      'Accuracy on 2,386 held-out emails was 98.6%, and the mean F1 score over five folds was 0.986. The dataset has easy patterns, so I would expect lower numbers on real inboxes.',
    ],
    did: [
      'Compared the vocabulary of fraud and normal mail before modelling',
      'Checked precision, recall, F1 and ROC-AUC, with 5-fold cross-validation',
      'Read the precision and recall trade-off to think about where to set the threshold',
    ],
    tools: 'Python, scikit-learn, pandas, seaborn',
    chart: 'fraud',
    repo: 'https://github.com/carlton1305/Email-Fraud-Detection',
  },
  {
    id: 'stocks',
    name: 'Equity market analysis',
    kind: 'data',
    year: '2026',
    result: 'Nvidia returned the most by far, and holders sat through a 66% fall to get it.',
    body: [
      'Risk and return for six large tech stocks, from January 2020 to January 2026. I compared yearly return, volatility and the worst peak-to-trough drop for each.',
      'Higher return came with higher volatility for Nvidia. Meta shows the other side: the second-highest volatility and the deepest fall, for a middling return.',
    ],
    did: [
      'Pulled daily adjusted prices with yfinance',
      'Computed annual return, volatility and maximum drawdown',
      'Plotted moving averages and the growth of one dollar',
    ],
    tools: 'Python, pandas, NumPy, Matplotlib, yfinance',
    chart: 'stocks',
    repo: 'https://github.com/carlton1305/Stock-Analysis',
  },
  {
    id: 'lstm',
    name: 'Stock forecasting with LSTM',
    kind: 'data',
    year: '2026',
    result: 'A neural network that follows the trend in Nasdaq, Inc. shares but smooths over the sharp moves.',
    body: [
      'A time-series model that reads the last 60 closing prices of NDAQ and predicts the next one. It trained on daily prices from 2015 through 2023, with the last fifth held back for testing.',
      'The predictions track direction well but sit below the real price for most of the test period and lag sudden jumps.',
    ],
    did: [
      'Built 60-day sliding windows and scaled prices to a 0 to 1 range',
      'Stacked two 50-unit LSTM layers with dropout',
      'Scored the model on mean squared error and plotted predicted against actual',
    ],
    tools: 'Python, TensorFlow/Keras, scikit-learn, yfinance',
    images: [
      { src: 'img/ndaq-lstm.webp', w: 996, h: 547, alt: 'Line chart of actual and predicted NDAQ prices over about 440 test days', caption: 'Actual and predicted price over the test period' },
    ],
    repo: 'https://github.com/carlton1305/Stock-Prediction-Model',
  },
  {
    id: 'oas',
    name: 'Pensions and work',
    kind: 'data',
    year: '2026',
    result: 'I expected Old Age Security to push seniors out of work. The data showed no significant effect.',
    body: [
      'A causal study for ECON 398, using 1,524 people aged 60 to 69 from the 2021 Canadian Census. Difference-in-differences compares people who qualify for the pension at 65 with people who do not.',
      'Both groups leave work after 65. The gap between them was not statistically significant (p = 0.43 in the baseline model). Only about 5% of the sample was ineligible, which limits how much it can detect.',
    ],
    did: [
      'Recoded raw census variables into treatment, timing and outcome',
      'Estimated a baseline model and one with gender, marital status and education',
      'Wrote up which assumptions the data could not test',
    ],
    tools: 'R, dplyr, ggplot2, stargazer',
    chart: 'oas',
    repo: 'https://github.com/carlton1305/Causal-Model-OAS-on-WorkForce',
  },
  {
    id: 'life',
    name: 'Life expectancy model',
    kind: 'data',
    year: '2026',
    result: 'Across 134 countries, each extra year of schooling went with 1.8 more years of life.',
    body: [
      'A multiple regression on WHO and UN data for 2007, built with three classmates. The final model explains 68.9% of the variation in life expectancy.',
      'Schooling was the strongest predictor. GDP was not significant at the 5% level once the other factors were in the model, although that changed when one influential country was removed.',
    ],
    did: [
      'Cleaned impossible values and narrowed the panel to one year',
      'Chose the model with best subset selection and F-tests',
      'Checked residuals, collinearity and influential points',
    ],
    tools: 'R, multiple linear regression',
    chart: 'life',
    repo: 'https://github.com/carlton1305/Life-expectancy-inference-model',
  },
  {
    id: 'minecraft',
    name: 'Minecraft player study',
    kind: 'data',
    year: '2025',
    result: 'Can age predict how long someone plays? No: the error was more than twice the average.',
    body: [
      'A group project for DSCI 100 with data from a UBC research server. We used k-nearest neighbours regression to predict hours played by 63 amateur players from their age.',
      'The typical error was 13.5 hours, while the average player logged 5.9. Many players recorded zero hours and a few played for over 100.',
    ],
    did: ['Tuned the number of neighbours with 5-fold cross-validation', 'Reported the negative result and why the data was hard to model'],
    tools: 'R, tidyverse, tidymodels',
    chart: 'minecraft',
  },
  {
    id: 'ieye',
    name: 'iEye eyewear store',
    kind: 'web',
    year: '2026',
    result: 'A full online shop for glasses, with a storefront for customers and an admin area for staff.',
    body: [
      'I worked on iEye as a full-stack developer from June to August 2026, in a team of three. Customers browse, search by brand, order and upload proof of payment. Staff manage products, brands, promotions, stores and orders.',
      'The code is private because it belongs to a working business.',
    ],
    did: [
      'Designed a normalized MySQL schema for products, orders and accounts',
      'Built the storefront and the admin dashboard in PHP',
      'Gathered requirements from stakeholders and kept them updated',
    ],
    tools: 'PHP, MySQL, JavaScript, CSS, Git',
    chart: 'ieye',
    isPrivate: true,
  },
  {
    id: 'bakes',
    name: '604 Bakes',
    kind: 'web',
    year: '2026',
    result: 'A storefront for a Vancouver bakery that sells Asian-inspired treats.',
    body: [
      'The site has pages for products, events and catering. The catalogue comes from a database, so the menu can change without touching code.',
      'An admin area handles prices, badges and photo galleries. The code is private.',
    ],
    did: [
      'Moved a static site to PHP and MySQL with a shared layout',
      'Built a signed-in admin area for products and photo uploads',
    ],
    tools: 'PHP 8, MySQL, JavaScript, CSS',
    chart: 'bakes',
    isPrivate: true,
  },
  {
    id: 'coinflip',
    name: 'Coin flip game',
    kind: 'game',
    year: '2025',
    result: 'Call the coin, build a streak, and decide when to cash out.',
    body: [
      'My CPSC 210 project, a desktop game in Java. Every correct call extends the streak, and cashing out offers a choice of two prizes to keep in your bag. The rarest prize only appears after more than five wins in a row.',
      'I rebuilt the rules in JavaScript so you can play it on this computer.',
    ],
    did: ['Separated the game model from the Swing interface', 'Saved and loaded the prize bag as JSON', 'Covered the model with unit tests'],
    tools: 'Java, Swing, JUnit, JSON',
    play: true,
    repo: 'https://github.com/carlton1305/Coin-Flip-Game',
  },
];

export const experience = [
  {
    org: 'iEye',
    role: 'Full-stack developer',
    when: 'Jun 2026 to Aug 2026',
    points: [
      'Built a full-stack e-commerce platform for eyewear retail in PHP and MySQL, with a customer storefront and an admin dashboard for inventory and orders.',
      'Designed a normalized relational schema and wrote the SQL behind products, orders and user accounts.',
      'Gathered requirements from stakeholders, turned them into features and sent regular progress updates.',
      'Worked in a team of 3 developers with Git, managing branches and resolving merge conflicts.',
    ],
    project: 'ieye',
  },
  {
    org: 'GILA Langara, Vancouver',
    role: 'Event coordinator',
    when: 'Sep 2023 to Aug 2024',
    points: [
      'Collected and organized event data from participants, volunteers and staff for internal reporting.',
      'Coordinated timelines and logistics across several events at once and kept everyone told of changes.',
      'Worked between teams and departments to fix problems quickly so events ran on time.',
    ],
  },
];

export const education = [
  { name: 'B.Sc. in Statistics, concentration in Economics', org: 'University of British Columbia', when: 'Aug 2024 to 2028 (expected)' },
  { name: 'Google Advanced Data Analytics Certificate', org: 'Coursera', when: 'Sep 2026', link: 'https://coursera.org/share/3497844857a37320306013cfff5fed04' },
  { name: 'Google Professional Data Analytics Certificate', org: 'Coursera', when: 'Jul 2026', link: 'https://coursera.org/share/0f2d08f6d9dd0f0598686959d97d1441' },
];

// The four projects on the résumé, in résumé order.
export const resumeProjects = [
  { id: 'uber', title: 'Uber Data Engineering & Analytics Pipeline', points: [
    'Designed an automated end-to-end ETL pipeline transforming raw NYC TLC/Uber trip data into a relational star schema for analytical querying.',
    'Orchestrated ingestion and transformation with Mage AI on a Google Cloud Compute Engine VM, moving data from Google Cloud Storage into BigQuery.',
    'Prototyped transformation logic in Python/pandas before scaling to a production pipeline with automated retries and data validation.',
    'Built an interactive Tableau dashboard connected live to BigQuery, surfacing hourly demand, vendor revenue and pickup concentration.',
  ] },
  { id: 'fraud', title: 'Email Fraud Detection (TF-IDF + Logistic Regression)', points: [
    'Built a binary text-classification pipeline using TF-IDF (1–2 grams) and Logistic Regression with class weighting to detect spam and fraud emails.',
    'Evaluated performance using precision, recall, F1-score and ROC-AUC with k-fold cross-validation.',
    'Interpreted precision-recall trade-offs to support threshold selection for fraud-screening workflows.',
  ] },
  { id: 'stocks', title: 'Equity Market Analysis', points: [
    'Analyzed daily price data for major U.S. tech equities (NVDA, AAPL, MSFT) using Python and yfinance.',
    'Computed annual return, volatility, Sharpe ratio and maximum drawdown to compare risk-adjusted performance.',
    'Benchmarked stocks against S&P 500 and NASDAQ, and visualized rolling trends to identify risk periods.',
  ] },
  { id: 'lstm', title: 'Stock Price Forecasting with LSTM', points: [
    'Developed a time-series forecasting model with TensorFlow/Keras to predict daily closing prices for Nasdaq, Inc. (NDAQ).',
    'Implemented a 60-day sliding-window pipeline and Min-Max scaling to improve training stability.',
    'Evaluated performance using Mean Squared Error and plotted predicted vs. actual trends.',
  ] },
];

// Things on the desk that open a project.
export const deskObjects = [
  { object: 'taxi', project: 'uber', label: 'Uber data pipeline' },
  { object: 'letters', project: 'fraud', label: 'Email fraud detection' },
  { object: 'chart', project: 'stocks', label: 'Equity market analysis' },
  { object: 'glasses', project: 'ieye', label: 'iEye eyewear store' },
  { object: 'coins', project: 'coinflip', label: 'Coin flip game' },
  { object: 'bread', project: 'bakes', label: '604 Bakes' },
];
