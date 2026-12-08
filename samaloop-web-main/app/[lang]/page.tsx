import type { Metadata } from 'next';
import HomeComponent from "@/components/page/Home";

type Props = {
  params: { lang: string }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const isEnglish = params.lang === 'en';

  return {
    title: isEnglish ? 'Samaloop | Find a Professional Coach' : 'Samaloop | Temukan Coach Profesional',
    description: isEnglish
      ? 'Find a professional coach from Loop Institute of Coaching to develop your strengths and reach your personal and professional goals.'
      : 'Temukan coach profesional dari Loop Institute of Coaching untuk mengembangkan kekuatan Anda dan mencapai tujuan pribadi serta profesional.',
    keywords: isEnglish ? 'Samaloop, Home' : 'Samaloop, Beranda',
    robots: {
      index: true,
      follow: true,
      nocache: true,
    },
  }
}

export default async function Home({ params }: Props) {
  return (
    <HomeComponent locale={params.lang === 'en' ? 'en' : 'id'} />
  );
}
