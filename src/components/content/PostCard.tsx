import React from 'react';
import { ArrowRight, ChefHat } from 'lucide-react';

export interface BlogPostSummary {
  id: number;
  title: string;
  slug: string;
  excerpt: string;
  coverImage: string;
  category: string;
  author: string;
  readTime: string;
  tags?: string[];
  isFeatured?: boolean;
  recipeJson?: unknown | null;
  createdAt: string;
}

interface PostCardProps {
  post: BlogPostSummary;
  onNavigate: (path: string) => void;
  featuredLayout?: boolean;
}

export const PostCard: React.FC<PostCardProps> = ({
  post,
  onNavigate,
  featuredLayout = false,
}) => {
  const hasRecipe = Boolean(post.recipeJson);
  const formattedDate = new Date(post.createdAt).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  return (
    <article
      className={`group overflow-hidden rounded-xl border border-[#D8C7FA] bg-white transition-colors hover:border-[#6C42B8]/50 ${
        featuredLayout ? 'grid md:grid-cols-12' : 'flex flex-col'
      }`}
    >
      <a
        href={`/blog/${post.slug}`}
        onClick={(e) => {
          e.preventDefault();
          onNavigate(`/blog/${post.slug}`);
        }}
        className={
          featuredLayout
            ? 'block overflow-hidden bg-[#F4F1EB] md:col-span-6'
            : 'block aspect-[16/10] overflow-hidden bg-[#F4F1EB]'
        }
      >
        <img
          src={post.coverImage}
          alt={post.title}
          loading="lazy"
          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
        />
      </a>

      <div
        className={`flex flex-1 flex-col justify-between p-5 sm:p-6 ${
          featuredLayout ? 'md:col-span-6' : ''
        }`}
      >
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] uppercase tracking-wider text-[#4A435C]">
            <span className="font-semibold text-[#6C42B8]">{post.category}</span>
            <span aria-hidden="true">&middot;</span>
            <span>{post.readTime}</span>
            {hasRecipe && (
              <>
                <span aria-hidden="true">&middot;</span>
                <span className="inline-flex items-center gap-1 font-semibold text-[#6C42B8]">
                  <ChefHat className="h-3 w-3" aria-hidden="true" />
                  Recipe
                </span>
              </>
            )}
          </div>

          <h3
            className={`font-serif font-bold text-[#0B0A0F] transition-colors group-hover:text-[#6C42B8] ${
              featuredLayout ? 'text-xl sm:text-2xl' : 'text-lg'
            }`}
          >
            <a
              href={`/blog/${post.slug}`}
              onClick={(e) => {
                e.preventDefault();
                onNavigate(`/blog/${post.slug}`);
              }}
            >
              {post.title}
            </a>
          </h3>

          <p className="line-clamp-3 text-sm leading-relaxed text-[#4A435C]">
            {post.excerpt}
          </p>
        </div>

        <div className="mt-4 flex items-center justify-between border-t border-[#F4F1EB] pt-3 text-xs text-[#4A435C]">
          <span>
            {post.author} &middot; {formattedDate}
          </span>
          <a
            href={`/blog/${post.slug}`}
            onClick={(e) => {
              e.preventDefault();
              onNavigate(`/blog/${post.slug}`);
            }}
            className="inline-flex items-center gap-1 font-semibold text-[#6C42B8] hover:underline"
          >
            <span>Read</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </div>
      </div>
    </article>
  );
};
