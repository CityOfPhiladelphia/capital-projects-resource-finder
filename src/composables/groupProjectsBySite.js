// this does the work the finder's former Carto SQL query did in the database: a self-join of
// capital_projects_for_finder grouped by site, with array_agg for the categories and projects and
// regexp_replace for the keywords. The finder now loads the plain table through the databridge gateway,
// which only accepts URLs up to about 2,100 characters, and the encoded query was longer than that,
// so the grouping happens here instead.
//
// takes the rows of the capital_projects_for_finder table, one row per project
// returns one row per site (same council district, location and site name) with:
//   site_category: the distinct client_category values of the site's projects
//   projects: the site's projects sorted by project name, with the fields the cards use
//   keywords: the distinct lowercase words from the site's projects, for keyword search
export const groupProjectsBySite = (projectRows) => {
  const sites = new Map();
  projectRows.forEach((row) => {
    const siteKey = JSON.stringify([row.council_district, row.lat, row.lon, row.site_name]);
    if (!sites.has(siteKey)) {
      sites.set(siteKey, {
        lat: row.lat,
        lon: row.lon,
        council_district: row.council_district,
        site_name: row.site_name,
        site_category: [],
        projects: [],
        keywords: [],
      });
    }
    const site = sites.get(siteKey);
    if (!site.site_category.includes(row.client_category)) {
      site.site_category.push(row.client_category);
    }
    site.projects.push({
      project_name: row.project_name,
      project_address: row.site_address,
      project_category: row.client_category,
      project_scope: row.project_scope,
      project_status: row.project_status,
      project_estimated_cost: row.project_estimated_cost,
      project_updates: row.project_updates,
      estimated_completion_season: row.estimated_completion_season,
      estimated_completion_year: row.estimated_completion_year,
      actual_completion: row.actual_completion,
      archive_date: row.archive_date,
      project_coordinator: row.project_coordinator,
      inspector: row.inspector,
      contact_email: row.contact_email,
      website_link: row.website_link,
      fields_hash: row.fields_hash,
    });
    site.keywords.push(getProjectKeywords(row));
  });
  return [...sites.values()].map((site) => ({
    ...site,
    // the finder's former Carto SQL query had no deliberate project order; its order was a side effect of
    // Postgres sorting the projects to remove duplicates (by inspector, then fields_hash)
    projects: site.projects.sort((a, b) => a.project_name.localeCompare(b.project_name)),
    keywords: [...new Set(site.keywords.join(',').toLowerCase().split(','))],
  }));
}

// returns the project's searchable words joined by commas
//
// each line matches a regexp_replace in the finder's former Carto SQL query, with one deliberate difference:
// - project_name, project_scope: the SQL used \W+ (written '\\W+' inside a JavaScript template string), same as here
// - project_updates: the SQL used [:punct:]?\W+. In Postgres, single-bracket [:punct:] is not the punctuation
//   class ([[:punct:]] is). It matches one of the characters : p u n c t, so words ending in p, u, n, c or t lost
//   their last letter ("project updates" became "projec,updates"). Punctuation is already matched by \W, so \W+
//   is what was meant.
// - project_coordinator, inspector: same pattern as the SQL. The range /-: also covers the digits 0-9, so digits
//   become word breaks too.
// - concat_ws skipped nulls, as the filter below does. lower() happens in groupProjectsBySite.
// - Postgres's \W treats accented letters (é, ñ) as letters and JavaScript's \W does not; no current data is affected
//
// compared with the Carto query on 2026-12-11: the same 222 sites, categories and projects; keywords differ only by
// the project_updates fix, which replaced clipped words like "projec" and "constructio" with whole words in 76 sites
const getProjectKeywords = (row) => {
  return [
    row.project_name?.replace(/\W+/g, ','),
    row.project_scope?.replace(/\W+/g, ','),
    row.project_updates?.replace(/\W+/g, ','),
    row.project_coordinator?.replace(/[\/-:;]/g, ','),
    row.inspector?.replace(/[\/-:;]/g, ','),
    row.estimated_completion_year,
    row.estimated_completion_season,
  ].filter((value) => value != null).join(',');
}
