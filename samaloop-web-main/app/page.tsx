import type { Metadata } from 'next';
import HomeComponent from "@/components/page/Home";

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: 'Samaloop | Temukan Coach Profesional',
    description: 'Temukan coach profesional dari Loop Institute of Coaching untuk mengembangkan kekuatan Anda dan mencapai tujuan pribadi serta profesional.',
    keywords: 'Samaloop, Beranda',
    robots: {
      index: true,
      follow: true,
      nocache: true,
    },
  }
}

export default async function Home() {
  return (
    <HomeComponent />
  );
}
