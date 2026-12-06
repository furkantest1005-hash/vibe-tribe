// Seeds the plaza, the ten demo rooms from the challenge brief (marked as sample profiles) and test accounts.
// Profile copy only restates what the challenge brief says about each project; no statistics are invented.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { hashPassword } from './auth.mjs';
import { validateRoom } from './validate.mjs';
import { DATA_DIR } from './db.mjs';

// Grid positions follow the brief's square layout: plaza = 2×2 at (0..1, 0..1). Eight rooms touch the plaza,
// YipLabs.be joins the lower edge (next to TOMMYYIPXYZ and B2G Pomodoro), Vestige sits above breezedeploy and VITAL.
export const SEED_ROOMS = [
  {
    slug: 'colateral', gx: -1, gy: 1, website: 'https://colateralai.com',
    profile: {
      name: 'CoLateral',
      tagline: 'A shared canvas for AI-built tools.',
      headline: 'Inside Nic’s basement studio — one canvas for AI tools.',
      category: 'AI tools',
      location: 'Ontario, Canada',
      audience: 'AI builders, indie developers and founders prototyping live tools',
      problem: 'A project can end up scattered across notes, files and chats.',
      price: 'CA$139 one-time license',
      metric: { label: 'Licenses sold', value: '10 licenses sold', as_of: '2026-12-03' },
      story: 'A project can end up scattered across notes, files and chats. Nic Vandewetering brings them onto one shared canvas for AI-built tools and builds it live on YouTube with viewers at the workbench.',
      primary_link: { label: 'Explore the tools', url: 'https://colateralai.com' },
      contact: { label: 'Visit CoLateral.ai', url: 'https://colateralai.com' },
      featured: [
        { title: 'Watch a build with Nic', description: 'Follow a feature from idea to demo at colateralai.com.', url: 'https://colateralai.com' },
        { title: 'AI Shared Canvas Workbench', description: 'Connect prompts, files and tools on a spatial board.', url: 'https://colateralai.com' },
      ],
    },
    room: {
      theme: { floor: '#E9E6F5', walls: '#F7F5FB', accent: '#7A5AE0', sign: '#B9A7F2', screen: '#72C6BD' },
      sign_text: 'CO·LAB AI',
      exterior: { style: 'gallery', roof: 'terrace', glow_color: '#7A5AE0', features: ['neon_sign', 'planters', 'solar_panels', 'rooftop_garden'] },
      objects: [
        { id: 'mf', type: 'mainframe', x: 9, y: 0, interaction: 'open_profile', label: 'COLATERAL PROFILE' },
        { id: 'wall', type: 'screen_wall', wall: 'north', x: 3, label: 'COLATERAL.COM', interaction: 'open_link', url: 'https://colateralai.com' },
        { id: 'sg', type: 'sign', wall: 'north', x: 0 },
        { id: 'wscr', type: 'screen_wall', wall: 'west', y: 7, label: 'AI NODE MAP', interaction: 'play_animation' },
        { id: 'mt', type: 'meeting_table', x: 4, y: 4, label: 'CANVAS WORKBENCH', interaction: 'show_text', text: 'Shared spatial canvas by Nic Vandewetering (Ontario, Canada) — CA$139 one-time license.' },
        { id: 'c1', type: 'chair', x: 3, y: 4 }, { id: 'c2', type: 'chair', x: 3, y: 5 },
        { id: 'c3', type: 'chair', x: 7, y: 4 }, { id: 'c4', type: 'chair', x: 7, y: 5 },
        { id: 'd1', type: 'monitor_desk', x: 0, y: 1, rotation: 90, label: 'AI PROMPT BAY', interaction: 'open_link', url: 'https://colateralai.com' },
        { id: 'd2', type: 'monitor_desk', x: 0, y: 4, rotation: 90, label: 'BUILD CANVAS', interaction: 'play_animation' },
        { id: 'ch1', type: 'chair', x: 1, y: 1 }, { id: 'ch2', type: 'chair', x: 1, y: 4 },
        { id: 'sr1', type: 'server_rack', x: 11, y: 3 }, { id: 'sr2', type: 'server_rack', x: 11, y: 4 }, { id: 'sr3', type: 'server_rack', x: 11, y: 5 },
        { id: 'wb', type: 'whiteboard', x: 8, y: 8, label: 'SPRINT GRAPH', interaction: 'show_text', text: 'CoLateral connects notes, repo files, chats and runnable UI widgets on one live canvas.' },
        { id: 'k1', type: 'kiosk', x: 2, y: 8, label: 'OPEN TOOLS', interaction: 'open_link', url: 'https://colateralai.com' },
        { id: 'p1', type: 'tall_plant', x: 0, y: 9 }, { id: 'p2', type: 'plant', x: 11, y: 9 },
        { id: 'rug', type: 'rug', x: 4, y: 7, color: '#B9A7F2' },
      ],
    },
  },
  {
    slug: 'breezedeploy', gx: -1, gy: 0, website: 'https://breezedeploy.dev',
    profile: {
      name: 'breezedeploy',
      tagline: 'Deploy a web app from a chat command.',
      headline: 'Say what to deploy. Get a live URL back.',
      category: 'Developer tools',
      location: 'Cloud Edge Network',
      audience: 'Builders, AI coding agents and solo developers shipping full-stack apps',
      problem: 'Cloud deployment configs slow down fast AI-assisted builds.',
      story: 'breezedeploy turns deploying a web app into a chat command: point your CLI or agent at a folder and get a live HTTPS app URL back in seconds.',
      primary_link: { label: 'Deploy an app', url: 'https://breezedeploy.dev' },
      contact: { label: 'Open breezedeploy.dev', url: 'https://breezedeploy.dev' },
      featured: [
        { title: 'One-Command Deploy', description: 'Ship Node, static and container apps from chat or CLI.', url: 'https://breezedeploy.dev' },
        { title: 'MCP Agent Deploy', description: 'Compatible with Claude Code, Codex and Gemini CLI.', url: 'https://breezedeploy.dev' },
      ],
    },
    room: {
      theme: { floor: '#DDEFF5', walls: '#F2FAFC', accent: '#3C8DDB', sign: '#5DBB63', screen: '#72C6BD' },
      sign_text: 'DEPLOY NOW',
      exterior: { style: 'hangar', roof: 'glass', glow_color: '#5CE1E6', features: ['neon_sign', 'solar_panels', 'flag'] },
      objects: [
        { id: 'mf', type: 'mainframe', x: 5, y: 1, interaction: 'open_profile', label: 'DEPLOY ENGINE' },
        { id: 'launch', type: 'counter', x: 4, y: 5, label: 'LAUNCH CONSOLE', interaction: 'open_link', url: 'https://breezedeploy.dev' },
        { id: 'scr', type: 'screen_wall', wall: 'north', x: 0, label: 'BREEZEDEPLOY.DEV', interaction: 'open_link', url: 'https://breezedeploy.dev' },
        { id: 'sg', type: 'sign', wall: 'north', x: 8 },
        { id: 'scr2', type: 'screen_wall', wall: 'west', y: 3, label: 'CLOUD CLUSTER', interaction: 'play_animation' },
        { id: 'r1', type: 'server_rack', x: 10, y: 0 }, { id: 'r2', type: 'server_rack', x: 11, y: 0 },
        { id: 'r3', type: 'server_rack', x: 10, y: 2 }, { id: 'r4', type: 'server_rack', x: 11, y: 2 },
        { id: 'r5', type: 'server_rack', x: 11, y: 4 }, { id: 'r6', type: 'server_rack', x: 11, y: 6 },
        { id: 'd1', type: 'monitor_desk', x: 1, y: 7, label: 'CLI TERMINAL', interaction: 'open_link', url: 'https://breezedeploy.dev' },
        { id: 'd2', type: 'monitor_desk', x: 1, y: 2, label: 'LOGS MONITOR', interaction: 'play_animation' },
        { id: 'ch', type: 'chair', x: 1, y: 8 }, { id: 'ch2', type: 'chair', x: 1, y: 3 },
        { id: 'k', type: 'kiosk', x: 9, y: 8, label: 'HEALTH STATUS', interaction: 'show_text', text: 'Cluster green! Containers provisioned automatically with readiness checks on /healthz.' },
        { id: 'p', type: 'tall_plant', x: 0, y: 11 },
        { id: 'rug', type: 'rug', x: 4, y: 2, color: '#3C8DDB' },
      ],
    },
  },
  {
    slug: 'tommyyipxyz', gx: 1, gy: 2, website: 'https://youtube.com/@TOMMYYIPXYZ',
    profile: {
      name: 'TOMMYYIPXYZ',
      tagline: 'Watch Tommy build with AI live on YouTube.',
      headline: 'Watch a build from first prompt to working app.',
      category: 'YouTube creator',
      location: 'Belgium',
      audience: 'People building real software and AI apps from scratch',
      problem: 'Short tutorials skip the messy debugging and real architecture fixes.',
      metric: { label: 'YouTube subscribers', value: '305K YouTube subscribers', as_of: '2026-12-03' },
      story: 'YouTube channel for people building with AI. Watch a build from first prompt to working app, including the fixes that short tutorials skip.',
      primary_link: { label: 'Watch the channel', url: 'https://youtube.com/@TOMMYYIPXYZ' },
      contact: { label: 'Contact Tommy', url: 'https://youtube.com/@TOMMYYIPXYZ' },
      featured: [
        { title: 'Live build replays', description: 'Watch a build from scratch on YouTube.', url: 'https://youtube.com/@TOMMYYIPXYZ' },
        { title: 'DollarVibeClub', description: 'Meet the builder community (separate destination).', url: 'https://dollarvibeclub.com' },
      ],
    },
    room: {
      theme: { floor: '#2A2F3A', walls: '#3A4150', accent: '#E5484D', sign: '#F2C06B', screen: '#72C6BD' },
      sign_text: 'ON AIR · LIVE',
      exterior: { style: 'studio', roof: 'terrace', glow_color: '#FF4B40', features: ['neon_sign', 'balcony', 'solar_panels', 'string_lights'] },
      objects: [
        { id: 'mf', type: 'mainframe', x: 10, y: 1, interaction: 'open_profile', label: 'CHANNEL PROFILE' },
        { id: 'play', type: 'screen_wall', wall: 'north', x: 2, label: '▶ YOUTUBE STUDIO', interaction: 'open_link', url: 'https://youtube.com/@TOMMYYIPXYZ' },
        { id: 'sc2', type: 'screen_wall', wall: 'north', x: 6, label: 'LIVE CHAT FEED', interaction: 'play_animation' },
        { id: 'onair', type: 'sign', wall: 'west', y: 1 },
        { id: 'pst', type: 'poster', wall: 'west', y: 8, label: '305K SUBS', color: '#E5484D' },
        { id: 'desk', type: 'monitor_desk', x: 3, y: 3, label: 'STREAMING PC', interaction: 'open_link', url: 'https://youtube.com/@TOMMYYIPXYZ' },
        { id: 'ch', type: 'chair', x: 3, y: 4 },
        { id: 'mic', type: 'microphone', x: 5, y: 4, label: 'PODCAST MIC', interaction: 'play_animation' },
        { id: 'cam', type: 'camera_tripod', x: 4, y: 7, rotation: 180, label: '4K STUDIO CAM', interaction: 'play_animation' },
        { id: 'rl1', type: 'ring_light', x: 2, y: 7 }, { id: 'rl2', type: 'ring_light', x: 7, y: 6 },
        { id: 'edit', type: 'monitor_desk', x: 0, y: 4, rotation: 90, label: 'VIDEO EDIT BAY', interaction: 'show_text', text: 'Timeline deck: cut, render and publish your Vibe Tribe livestream straight to @TOMMYYIPXYZ!' },
        { id: 'dvc', type: 'kiosk', x: 9, y: 6, label: 'DOLLARVIBECLUB', interaction: 'open_link', url: 'https://dollarvibeclub.com' },
        { id: 'sofa', type: 'sofa', x: 8, y: 8 },
        { id: 'ct', type: 'coffee_table', x: 8, y: 10 },
        { id: 'rug', type: 'rug', x: 2, y: 2, color: '#E5484D' },
        { id: 'p', type: 'tall_plant', x: 11, y: 11 },
      ],
    },
  },
  {
    slug: 'vital', gx: 0, gy: -1, website: 'https://vital-web-sigma.vercel.app',
    profile: {
      name: 'VITAL',
      tagline: 'Track workouts, food and water together.',
      headline: 'Workouts, food and water in one daily tracker.',
      category: 'Health & fitness',
      audience: 'Builders & athletes balancing training, nutrition and hydration',
      problem: 'Fitness metrics split across separate gym, calorie and water apps.',
      story: 'VITAL tracks workouts, food and water together in one clean dashboard so healthy daily habits stay effortless.',
      primary_link: { label: 'Open VITAL', url: 'https://vital-web-sigma.vercel.app' },
      contact: { label: 'Launch VITAL App', url: 'https://vital-web-sigma.vercel.app' },
      featured: [
        { title: 'All-in-One Wellness App', description: 'Log training sets, meals and daily hydration.', url: 'https://vital-web-sigma.vercel.app' },
      ],
    },
    room: {
      theme: { floor: '#E3F4E4', walls: '#F5FBF4', accent: '#5DBB63', sign: '#5DBB63', screen: '#9BE3A2' },
      sign_text: 'VITAL GYM',
      exterior: { style: 'gym', roof: 'garden', glow_color: '#7EE04A', features: ['neon_sign', 'planters', 'bike_rack', 'rooftop_garden'] },
      objects: [
        { id: 'mf', type: 'mainframe', x: 10, y: 9, interaction: 'open_profile', label: 'VITAL PROFILE' },
        { id: 'dash', type: 'screen_wall', wall: 'north', x: 4, label: 'VITAL APP LIVE', interaction: 'open_link', url: 'https://vital-web-sigma.vercel.app' },
        { id: 'sg', type: 'sign', wall: 'north', x: 0 },
        { id: 't1', type: 'treadmill', x: 0, y: 1, rotation: 90, label: 'CARDIO RUN', interaction: 'play_animation' },
        { id: 't2', type: 'treadmill', x: 0, y: 4, rotation: 90, label: 'SPRINT DECK', interaction: 'play_animation' },
        { id: 'w1', type: 'weights_rack', x: 3, y: 0, label: 'STRENGTH BARBELLS', interaction: 'play_animation' },
        { id: 'w2', type: 'weights_rack', x: 9, y: 0, label: 'FREE WEIGHTS', interaction: 'play_animation' },
        { id: 'water', type: 'water_station', x: 11, y: 4, label: 'HYDRATION BAR', interaction: 'show_text', text: '+500 ml logged! Stay hydrated for peak daily energy.' },
        { id: 'nut', type: 'counter', x: 7, y: 6, label: 'MACRO FUEL BAR', interaction: 'open_link', url: 'https://vital-web-sigma.vercel.app' },
        { id: 'pc', type: 'monitor_desk', x: 3, y: 7, label: 'COACH TERMINAL', interaction: 'open_link', url: 'https://vital-web-sigma.vercel.app' },
        { id: 'ch', type: 'chair', x: 3, y: 8 },
        { id: 'mat', type: 'rug', x: 3, y: 3, color: '#9BE3A2' },
        { id: 'p1', type: 'plant', x: 11, y: 6 }, { id: 'p2', type: 'tall_plant', x: 0, y: 9 }, { id: 'b', type: 'bean_bag', x: 2, y: 8 },
      ],
    },
  },
  {
    slug: 'dollarvibeclub', gx: 2, gy: 0, website: 'https://dollarvibeclub.com',
    profile: {
      name: 'DollarVibeClub',
      tagline: 'A virtual square for the Vibe Club community.',
      headline: 'The virtual square where the Vibe Club community meets.',
      category: 'Community',
      audience: 'Solo founders, hackathon builders and Vibe Club supporters',
      story: 'DollarVibeClub is a virtual square for the Vibe Club community and the home of the Solo Buildathon. Note: it is a separate destination from Tommy’s YouTube channel.',
      primary_link: { label: 'Visit the club', url: 'https://dollarvibeclub.com' },
      contact: { label: 'DollarVibeClub.com', url: 'https://dollarvibeclub.com' },
      featured: [
        { title: 'DollarVibeClub HQ', description: 'Join builders, explore showcases and community rooms.', url: 'https://dollarvibeclub.com' },
        { title: 'Watch TOMMYYIPXYZ', description: 'Tommy’s separate AI live-building YouTube channel.', url: 'https://youtube.com/@TOMMYYIPXYZ' },
      ],
    },
    room: {
      theme: { floor: '#F4ECD8', walls: '#FBF7EC', accent: '#E4B24A', sign: '#E4B24A', screen: '#72C6BD' },
      sign_text: '$VIBE CLUB',
      exterior: { style: 'clubhouse', roof: 'terrace', glow_color: '#F2C06B', features: ['bunting', 'string_lights', 'flag', 'patio_tables'] },
      objects: [
        { id: 'mf', type: 'mainframe', x: 0, y: 8, interaction: 'open_profile', label: 'CLUB PROFILE' },
        { id: 'stage', type: 'stage', x: 4, y: 0 },
        { id: 'pod', type: 'podium', x: 5, y: 1, label: 'COMMUNITY STAGE', interaction: 'play_animation' },
        { id: 'board', type: 'screen_wall', wall: 'west', y: 1, label: 'DOLLARVIBECLUB.COM', interaction: 'open_link', url: 'https://dollarvibeclub.com' },
        { id: 'nscr', type: 'screen_wall', wall: 'north', x: 0, label: 'CLUB EVENTS', interaction: 'open_link', url: 'https://dollarvibeclub.com' },
        { id: 'trophy', type: 'trophy_case', x: 9, y: 0, label: 'FOUNDERS WALL', interaction: 'show_text', text: 'Solo Buildathon Hall of Makers & Community Builders!' },
        { id: 'gold', type: 'sculpture', x: 5, y: 5, color: '#E4B24A', label: 'GOLDEN $ EMBLEM', interaction: 'play_animation' },
        { id: 's1', type: 'sofa', x: 2, y: 7 }, { id: 's2', type: 'sofa', x: 8, y: 7 },
        { id: 'pc', type: 'monitor_desk', x: 9, y: 2, label: 'CLUB PORTAL', interaction: 'open_link', url: 'https://dollarvibeclub.com' },
        { id: 'k', type: 'kiosk', x: 11, y: 4, label: 'JOIN CLUB', interaction: 'open_link', url: 'https://dollarvibeclub.com' },
        { id: 'rug', type: 'rug', x: 4, y: 4, color: '#E4B24A' },
        { id: 'p', type: 'tall_plant', x: 11, y: 11 },
      ],
    },
  },
  {
    slug: 'b2g-pomodoro', gx: 2, gy: 1, website: 'https://b2gpomodoro.me',
    profile: {
      name: 'B2G Pomodoro',
      tagline: 'A focus timer set in painted scenery.',
      headline: 'Focus for 25 minutes inside a serene painted scene.',
      category: 'Productivity',
      audience: 'Deep workers, students and creators needing calm focus blocks',
      story: 'B2G Pomodoro turns 25-minute focus sessions into a calming visual retreat inside hand-painted scenery.',
      primary_link: { label: 'Start a focus session', url: 'https://b2gpomodoro.me' },
      contact: { label: 'Open B2GPomodoro.me', url: 'https://b2gpomodoro.me' },
      featured: [
        { title: 'Live 25:00 Painted Timer', description: 'Jump straight into a 25-minute focus sprint.', url: 'https://b2gpomodoro.me' },
      ],
    },
    room: {
      theme: { floor: '#EFE2CC', walls: '#FAF4E8', accent: '#F29A4A', sign: '#F29A4A', screen: '#F7D9B8' },
      sign_text: 'FOCUS 25:00',
      exterior: { style: 'clocktower', roof: 'pitched', glow_color: '#F29A4A', features: ['planters', 'string_lights', 'patio_tables'] },
      objects: [
        { id: 'mf', type: 'mainframe', x: 10, y: 8, interaction: 'open_profile', label: 'POMODORO PROFILE' },
        { id: 'timer', type: 'timer_display', x: 5, y: 2, label: '25:00 FOCUS', interaction: 'open_link', url: 'https://b2gpomodoro.me' },
        { id: 'desk', type: 'monitor_desk', x: 5, y: 5, label: 'SESSION DESK', interaction: 'open_link', url: 'https://b2gpomodoro.me' },
        { id: 'chair', type: 'armchair', x: 5, y: 6 },
        { id: 'win1', type: 'window', wall: 'north', x: 1 }, { id: 'win2', type: 'window', wall: 'north', x: 8 },
        { id: 'paint', type: 'poster', wall: 'west', y: 4, label: 'PAINTED HILLS', color: '#F29A4A' },
        { id: 'sg', type: 'sign', wall: 'north', x: 4 },
        { id: 'k', type: 'kiosk', x: 2, y: 8, label: 'SCENERY PRESETS', interaction: 'show_text', text: 'Pick Alpine Dawn, Coastal Dusk or Bamboo Rain in the B2G Pomodoro focus suite.' },
        { id: 'p1', type: 'tall_plant', x: 0, y: 0 }, { id: 'p2', type: 'plant', x: 1, y: 6 },
        { id: 'p3', type: 'plant', x: 9, y: 3 }, { id: 'p4', type: 'tall_plant', x: 11, y: 0 },
        { id: 'shelf', type: 'bookshelf', x: 0, y: 2, rotation: 90 },
        { id: 'rug', type: 'rug', x: 4, y: 4, color: '#F7D9B8' },
        { id: 'lamp', type: 'lamp', x: 8, y: 6 },
      ],
    },
  },
  {
    slug: 'novafront', gx: 1, gy: -1, website: 'https://novafront.cc',
    profile: {
      name: 'NovaFront',
      tagline: 'Portfolio sites and bookings for freelancers.',
      headline: 'A polished portfolio and booking page, ready for clients.',
      category: 'Freelance tools',
      audience: 'Designers, consultants and independent freelancers',
      story: 'NovaFront gives freelancers sleek custom portfolio sites paired with built-in client call bookings.',
      primary_link: { label: 'See portfolios', url: 'https://novafront.cc' },
      contact: { label: 'Visit NovaFront.cc', url: 'https://novafront.cc' },
      featured: [
        { title: 'Freelancer Portfolio Studio', description: 'Showcase case studies and accept instant bookings.', url: 'https://novafront.cc' },
      ],
    },
    room: {
      theme: { floor: '#E6EEF8', walls: '#F6F9FD', accent: '#4F7DF3', sign: '#4F7DF3', screen: '#BFD3FF' },
      sign_text: 'NOVAFRONT',
      exterior: { style: 'agency', roof: 'terrace', glow_color: '#4F7DF3', features: ['awning', 'neon_sign', 'patio_tables'] },
      objects: [
        { id: 'mf', type: 'mainframe', x: 0, y: 0, interaction: 'open_profile', label: 'NOVAFRONT PROFILE' },
        { id: 'pf1', type: 'screen_wall', wall: 'north', x: 3, label: 'NOVAFRONT.CC', interaction: 'open_link', url: 'https://novafront.cc' },
        { id: 'pf2', type: 'screen_wall', wall: 'north', x: 7, label: 'SITE SHOWCASE', interaction: 'play_animation' },
        { id: 'cal', type: 'screen_wall', wall: 'west', y: 4, label: 'CLIENT BOOKINGS', interaction: 'open_link', url: 'https://novafront.cc' },
        { id: 'easel', type: 'easel', x: 4, y: 3, label: 'PORTFOLIO UI', interaction: 'show_text', text: 'Custom theme presets, case study layouts and instant Stripe/calendar booking flows.' },
        { id: 'easel2', type: 'easel', x: 7, y: 3, label: 'CLIENT DECK', interaction: 'play_animation' },
        { id: 'desk', type: 'monitor_desk', x: 8, y: 6, label: 'DESIGN STUDIO', interaction: 'open_link', url: 'https://novafront.cc' },
        { id: 'ch', type: 'chair', x: 8, y: 7 },
        { id: 'pres', type: 'coffee_table', x: 3, y: 7 },
        { id: 'a1', type: 'armchair', x: 2, y: 7 }, { id: 'a2', type: 'armchair', x: 5, y: 7 },
        { id: 'k', type: 'kiosk', x: 1, y: 9, label: 'BOOK A CALL', interaction: 'open_link', url: 'https://novafront.cc' },
        { id: 'rug', type: 'rug', x: 3, y: 5, color: '#BFD3FF' },
        { id: 'p', type: 'tall_plant', x: 11, y: 11 },
      ],
    },
  },
  {
    slug: 'hey-quad', gx: 0, gy: 2, website: 'https://heyquad.com',
    profile: {
      name: 'Hey Quad',
      tagline: 'Business phones with an AI receptionist.',
      headline: 'An AI receptionist that answers every business call.',
      category: 'Communications',
      audience: 'Small businesses, studios and teams handling inbound client calls',
      story: 'Hey Quad equips business phone lines with a friendly AI receptionist that answers, qualifies callers and routes appointments 24/7.',
      primary_link: { label: 'Meet the receptionist', url: 'https://heyquad.com' },
      contact: { label: 'Try HeyQuad.com', url: 'https://heyquad.com' },
      featured: [
        { title: 'AI Voice Receptionist', description: 'Instant call answering, routing & calendar booking.', url: 'https://heyquad.com' },
      ],
    },
    room: {
      theme: { floor: '#E4F1F1', walls: '#F4FAFA', accent: '#1FA6A0', sign: '#1FA6A0', screen: '#72C6BD' },
      sign_text: 'HEY QUAD AI',
      exterior: { style: 'tower', roof: 'dome', glow_color: '#1FA6A0', features: ['neon_sign', 'awning', 'planters'] },
      objects: [
        { id: 'mf', type: 'mainframe', x: 10, y: 0, interaction: 'open_profile', label: 'HEY QUAD PROFILE' },
        { id: 'desk', type: 'counter', x: 4, y: 6, label: 'AI SWITCHBOARD', interaction: 'open_link', url: 'https://heyquad.com' },
        { id: 'phone', type: 'phone_sculpture', x: 5, y: 2, label: 'INCOMING CALL', interaction: 'play_animation' },
        { id: 'calls', type: 'screen_wall', wall: 'north', x: 1, label: 'HEYQUAD.COM', interaction: 'open_link', url: 'https://heyquad.com' },
        { id: 'sg', type: 'sign', wall: 'north', x: 5 },
        { id: 'wave', type: 'screen_wall', wall: 'west', y: 3, label: 'VOICE WAVE', interaction: 'play_animation' },
        { id: 'ch1', type: 'armchair', x: 1, y: 8 }, { id: 'ch2', type: 'armchair', x: 2, y: 8 },
        { id: 'tbl', type: 'coffee_table', x: 1, y: 9 },
        { id: 'pc', type: 'monitor_desk', x: 8, y: 8, label: 'CALL LOGS PC', interaction: 'open_link', url: 'https://heyquad.com' },
        { id: 'k', type: 'kiosk', x: 9, y: 5, label: 'TEST CALL', interaction: 'show_text', text: 'Hey Quad AI Receptionist: answers calls in natural voice, books appointments & forwards urgent callers.' },
        { id: 'rug', type: 'rug', x: 4, y: 3, color: '#72C6BD' },
        { id: 'p', type: 'tall_plant', x: 11, y: 11 }, { id: 'p2', type: 'plant', x: 0, y: 0 },
      ],
    },
  },
  {
    slug: 'yiplabs-be', gx: 2, gy: 2, website: 'https://yiplabs.be',
    profile: {
      name: 'YipLabs.be',
      tagline: 'Hunter builds custom WordPress websites.',
      headline: 'Custom WordPress websites, crafted by Hunter.',
      category: 'Web development',
      location: 'Belgium',
      audience: 'Businesses wanting fast, bespoke WordPress architecture',
      story: 'At YipLabs.be in Belgium, Hunter engineers fast, custom WordPress websites without bloated templates.',
      primary_link: { label: 'See the work', url: 'https://yiplabs.be' },
      contact: { label: 'Visit YipLabs.be', url: 'https://yiplabs.be' },
      featured: [
        { title: 'Custom WordPress Craft', description: 'Tailored Gutenberg blocks, speed tuning & clean design.', url: 'https://yiplabs.be' },
      ],
    },
    room: {
      theme: { floor: '#E9EDF2', walls: '#F7F8FA', accent: '#21759B', sign: '#21759B', screen: '#9CCBE3' },
      sign_text: 'YIPLABS.BE',
      exterior: { style: 'aframe', roof: 'garden', glow_color: '#21759B', features: ['solar_panels', 'bike_rack', 'string_lights'] },
      objects: [
        { id: 'mf', type: 'mainframe', x: 10, y: 9, interaction: 'open_profile', label: 'YIPLABS PROFILE' },
        { id: 'ws', type: 'monitor_desk', x: 3, y: 1, label: 'HUNTER WORKSTATION', interaction: 'open_link', url: 'https://yiplabs.be' },
        { id: 'ch', type: 'chair', x: 3, y: 2 },
        { id: 'big', type: 'screen_wall', wall: 'north', x: 7, label: 'YIPLABS.BE', interaction: 'open_link', url: 'https://yiplabs.be' },
        { id: 'sg', type: 'sign', wall: 'north', x: 0 },
        { id: 'sites', type: 'screen_wall', wall: 'west', y: 2, label: 'WP LIVE BUILDS', interaction: 'play_animation' },
        { id: 'srv', type: 'server_rack', x: 11, y: 0 }, { id: 'srv2', type: 'server_rack', x: 11, y: 2 },
        { id: 'tools', type: 'shelf', x: 0, y: 6, rotation: 90 },
        { id: 'tools2', type: 'shelf_wall', wall: 'west', y: 7 },
        { id: 'desk2', type: 'monitor_desk', x: 6, y: 5, label: 'STAGE PREVIEW', interaction: 'open_link', url: 'https://yiplabs.be' },
        { id: 'ch2', type: 'chair', x: 6, y: 6 },
        { id: 'k', type: 'kiosk', x: 1, y: 9, label: 'WP PORTFOLIO', interaction: 'open_link', url: 'https://yiplabs.be' },
        { id: 'rug', type: 'rug', x: 5, y: 4, color: '#9CCBE3' },
        { id: 'p', type: 'plant', x: 0, y: 11 },
      ],
    },
  },
  {
    slug: 'vestige', gx: -1, gy: -1, website: 'https://learnvestige.app',
    profile: {
      name: 'Vestige',
      tagline: 'Read or hear stories of history and myth.',
      headline: 'Interactive stories of history and myth, to read or hear.',
      category: 'Education',
      audience: 'Curious minds exploring ancient civilizations, legends and history',
      story: 'Vestige lets you read or listen to richly told stories from world history and classical mythology.',
      primary_link: { label: 'Open the library', url: 'https://learnvestige.app' },
      contact: { label: 'LearnVestige.app', url: 'https://learnvestige.app' },
      featured: [
        { title: 'Interactive Myth Library', description: 'Read & listen to audio chapters at learnvestige.app.', url: 'https://learnvestige.app' },
      ],
    },
    room: {
      theme: { floor: '#E8DCC6', walls: '#F3EBDC', accent: '#8C6A3F', sign: '#E4B24A', screen: '#F2C06B' },
      sign_text: 'VESTIGE MYTHS',
      exterior: { style: 'library', roof: 'dome', glow_color: '#E4B24A', features: ['fountain', 'planters', 'flag'] },
      objects: [
        { id: 'mf', type: 'mainframe', x: 10, y: 9, interaction: 'open_profile', label: 'VESTIGE PROFILE' },
        { id: 'book', type: 'open_book', x: 5, y: 4, label: 'LEARNVESTIGE.APP', interaction: 'open_link', url: 'https://learnvestige.app' },
        { id: 'sg', type: 'sign', wall: 'north', x: 5 },
        { id: 'pst', type: 'poster', wall: 'west', y: 1, label: 'MYTH ARCHIVE', color: '#8C6A3F' },
        { id: 'b1', type: 'bookshelf', x: 1, y: 0 }, { id: 'b2', type: 'bookshelf', x: 3, y: 0 },
        { id: 'b3', type: 'bookshelf', x: 7, y: 0 }, { id: 'b4', type: 'bookshelf', x: 9, y: 0 },
        { id: 'b5', type: 'bookshelf', x: 0, y: 3, rotation: 90 }, { id: 'b6', type: 'bookshelf', x: 0, y: 6, rotation: 90 },
        { id: 'col1', type: 'column', x: 3, y: 3 }, { id: 'col2', type: 'column', x: 8, y: 3 },
        { id: 'col3', type: 'column', x: 3, y: 7 }, { id: 'col4', type: 'column', x: 8, y: 7 },
        { id: 'st1', type: 'sculpture', x: 11, y: 3, label: 'ATHENA STATUE', interaction: 'show_text', text: 'Stories of Athens, Mesopotamia, Norse sagas & world history narrated at learnvestige.app.' },
        { id: 'tbl', type: 'table', x: 9, y: 5, label: 'AUDIO CODEX', interaction: 'open_link', url: 'https://learnvestige.app' },
        { id: 'scroll', type: 'table', x: 1, y: 9, label: 'SCROLL ARCHIVE', interaction: 'open_link', url: 'https://learnvestige.app' },
        { id: 'rug', type: 'rug', x: 4, y: 3, color: '#E4B24A' },
      ],
    },
  },
];

export function seed(db, { quiet = false } = {}) {
  if (db.prepare('SELECT COUNT(*) AS n FROM businesses').get().n > 0) return null;
  const accountsFile = path.join(DATA_DIR, 'test-accounts.json');
  const pw = () => crypto.randomBytes(9).toString('base64url');
  const accounts = [
    { username: 'admin', email: 'admin@vibetribe.test', display_name: 'Vibe Tribe Admin', role: 'admin', ready: true },
    { username: 'tommy', email: 'tommy@vibetribe.test', display_name: 'Tommy (judge)', role: 'admin', ready: true },
    { username: 'judge1', email: 'judge1@vibetribe.test', display_name: 'Judge One', role: 'member', ready: true },
    { username: 'judge2', email: 'judge2@vibetribe.test', display_name: 'Judge Two', role: 'member', ready: true },
    { username: 'newmember', email: 'newmember@vibetribe.test', display_name: 'Fresh Member', role: 'member', ready: false },
  ].map(a => ({ ...a, password: process.env[`VT_PW_${a.username.toUpperCase()}`] || pw() }));

  db.exec('BEGIN');
  try {
    const insU = db.prepare('INSERT INTO users (username, email, display_name, password_hash, role) VALUES (?, ?, ?, ?, ?)');
    for (const a of accounts) {
      const id = Number(insU.run(a.username, a.email, a.display_name, hashPassword(a.password), a.role).lastInsertRowid);
      if (a.ready) {
        db.prepare('INSERT INTO memberships (user_id) VALUES (?)').run(id);
        db.prepare("INSERT INTO listing_payments (user_id, amount_cents, reference, status) VALUES (?, 1000, ?, 'succeeded')").run(id, 'demo_seed_' + crypto.randomBytes(6).toString('hex'));
      }
    }
    for (const [gx, gy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) db.prepare("INSERT INTO world_locations (kind, gx, gy) VALUES ('plaza', ?, ?)").run(gx, gy);
    for (const r of SEED_ROOMS) {
      const { ok, errors, content } = validateRoom({ profile: r.profile, room: r.room }, { forSubmit: true });
      if (!ok) throw new Error(`seed room ${r.slug} invalid: ${errors.join('; ')}`);
      const b = db.prepare('INSERT INTO businesses (slug, name, website, is_seed) VALUES (?, ?, ?, 1)').run(r.slug, r.profile.name, r.website);
      const loc = db.prepare("INSERT INTO world_locations (kind, gx, gy) VALUES ('room', ?, ?)").run(r.gx, r.gy);
      const room = db.prepare('INSERT INTO rooms (business_id, location_id) VALUES (?, ?)').run(b.lastInsertRowid, loc.lastInsertRowid);
      const v = db.prepare("INSERT INTO room_versions (room_id, number, status, source, content_json) VALUES (?, 1, 'approved', 'seed', ?)").run(room.lastInsertRowid, JSON.stringify(content));
      db.prepare('UPDATE rooms SET approved_version_id = ? WHERE id = ?').run(v.lastInsertRowid, room.lastInsertRowid);
      db.prepare('INSERT INTO vote_baselines (room_id, net) VALUES (?, 0)').run(room.lastInsertRowid);
    }
    db.exec('COMMIT');
  } catch (e) { db.exec('ROLLBACK'); throw e; }
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(accountsFile, JSON.stringify({ note: 'Local test accounts created on first start. Do not reuse these passwords anywhere else.', accounts: accounts.map(({ username, email, password, role, ready }) => ({ username, email, password, role, membership_and_payment_done: ready })) }, null, 2));
  if (!quiet) console.log(`[seed] 10 demo rooms + ${accounts.length} test accounts. Credentials: ${accountsFile}`);
  return accounts;
}
