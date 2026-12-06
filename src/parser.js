import * as cheerio from 'cheerio';
import { normalizeStatus, normalizeType } from './utils.js';

function slugFromUrl(url) {
  return url.replace(/\/$/, '').split('/').pop();
}

export function parseIndexPage(html) {
  const $ = cheerio.load(html);
  const novels = [];

  $('.search_main_box_nu').each((_, el) => {
    const titleEl = $(el).find('.search_title a');
    const url     = titleEl.attr('href') || '';
    const slug    = slugFromUrl(url);

    novels.push({
      slug,
      title:    titleEl.text().trim(),
      url,
      status:   normalizeStatus($(el).find('.search_tags .bg-new').text()),
      language: $(el).find('.search_lang a').text().trim(),
      type:     normalizeType($(el).find('.search_type').text()),
    });
  });

  return novels;
}

export function parseDetailPage(html, slug, url) {
  const $ = cheerio.load(html);

  const aliases = $('#editassociated').html() 
    ? $('#editassociated').html().split(/<br\s*\/?>|\n|,/).map(s => cheerio.load(s).text().trim()).filter(Boolean)
    : [];

  const genres = $('#seriesgenre a').map((_, el) => $(el).text().trim()).get();
  const tags   = $('#showtags a').map((_, el) => $(el).text().trim()).get();

  const originalPublishers = $('#showopublisher a').map((_, el) => $(el).text().trim()).get();
  const englishPublishers  = $('#showepublisher a').map((_, el) => $(el).text().trim()).get();

  const releaseYear = $('#edityear').text().trim();

  return {
    slug,
    title:              $('div.w-blog-content h1').text().trim(),
    cover:              $('.seriesimg img').attr('src') || null,
    description:        $('#editdescription').text().trim(),
    aliases:            JSON.stringify(aliases),
    genres:             JSON.stringify(genres),
    tags:               JSON.stringify(tags),
    author:             $('#showauthors a').text().trim(),
    status:             normalizeStatus($('#editstatus').text().trim()),
    type:               normalizeType($('#showtype a').text().trim()),
    language:           $('#showlang a').text().trim(),
    original_publishers: JSON.stringify(originalPublishers),
    english_publishers:  JSON.stringify(englishPublishers),
    total_chapters:     $('.l-novel-con .chp-release').first().text().trim(),
    release_year:       releaseYear,
    nu_url:             url,
    cached_at:          Date.now(),
  };
}
