# 🏆 Codeforces Wrapped

A sleek, dynamic, "Spotify Wrapped"-style web application that visualizes a user's competitive programming journey on Codeforces. Built with **Next.js**, **React**, and modern CSS.

## ✨ Features

- **Story Mode Analytics**: Engaging, slide-by-slide presentation of your Codeforces stats, including "Personality" and "Rival Topics" insights.
- **Interactive Heatmap**: Visualizes your daily submission activity over time, similar to GitHub's contribution graph.
- **Rating Progression**: Visuals showing your rating changes and peak ratings throughout your competitive programming journey.
- **Milestones & Breakthroughs**: Identifies your best contest performances, longest streaks, and problem-solving milestones.
- **Sharable Snapshots**: Generate and download an image of your final Wrapped summary to share with friends or on social media.
- **Premium Aesthetics**: A responsive, beautifully designed dark-mode interface with smooth transitions and micro-animations.

## 🛠️ Tech Stack

- **Framework**: [Next.js 16](https://nextjs.org/) (App Router)
- **UI Library**: [React 19](https://react.dev/)
- **Styling**: Custom CSS (`globals.css`) and [Tailwind CSS v4](https://tailwindcss.com/)
- **Image Generation**: [`html-to-image`](https://www.npmjs.com/package/html-to-image) for rendering shareable statistic cards
- **Data Source**: Official [Codeforces API](https://codeforces.com/apiHelp)

## 📁 Project Structure

```text
cf-wrapped/
├── app/
│   ├── api/
│   │   └── wrapped/
│   │       └── [handle]/
│   │           └── route.js     # Backend logic fetching & crunching CF API data
│   ├── result/
│   │   └── page.js              # The "Wrapped" UI presentation (slides, charts, heatmap)
│   ├── globals.css              # Global styling, tokens, and animations
│   ├── layout.js                # Root HTML layout
│   └── page.js                  # Landing page for entering the CF handle
├── public/                      # Static assets and icons
├── next.config.mjs              # Next.js configuration
├── package.json                 # Project dependencies & scripts
└── postcss.config.mjs           # PostCSS configuration for Tailwind
```

## 🚀 Getting Started

### Prerequisites

- **Node.js** (v18.17 or higher recommended)
- **npm** (or yarn/pnpm/bun)

### 1. Clone the Repository

```bash
git clone https://github.com/your-username/cf-wrapped.git
cd cf-wrapped
```

### 2. Install Dependencies

```bash
npm install
```

### 3. Run the Development Server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser. Enter any valid Codeforces handle (e.g., `tourist`, `Errichto`) to see their competitive programming Wrapped!

## 🌐 Deployment

The application is fully compatible with serverless deployment platforms. The easiest way to deploy is using [Vercel](https://vercel.com/):

1. Push your code to a GitHub repository.
2. Import the project into Vercel.
3. Vercel will automatically detect Next.js and configure the correct build settings (`next build`).
4. Click **Deploy**.

## 🤝 Contributing

Contributions, issues, and feature requests are welcome!
If you have ideas for new analytics slides (e.g., programming language statistics, specific algorithm tags breakdown), feel free to fork the repository, make your changes, and open a Pull Request.

## 📄 License

This project is licensed under the MIT License.
