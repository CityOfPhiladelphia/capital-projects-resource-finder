import { getShortestSiteName } from '@/composables/getShortestSiteName';
import { normalizeCategory as normalizeSiteCategory } from '@/composables/normalizeCategory';
import { expandContractions } from '@/composables/expandContractions';
import { groupProjectsBySite } from '@/composables/groupProjectsBySite';

export default {
  id: 'capital_projects',
  type: 'http-get',
  dependent: 'none',
  resettable: false,
  replaceOnSuccess: true,
  url: 'https://api-prod.phila.gov/databridge-api/v1/get',
  options: {
    params: {
      table: 'capital_projects_for_finder',
      // set from .env.local for local dev and from a GitHub secret in the deploy workflows
      client_id: import.meta.env.VITE_GATEWAY_CLIENT_ID,
    },
    success: function (data) {
      const sites = groupProjectsBySite(data.data.features.map((feature) => feature.properties));
      sites.forEach((row) => {
        row.site_name = getShortestSiteName(row.site_name);
        row.site_category = normalizeSiteCategory(row.site_category);
        row.keywords = [... new Set(row.keywords.flatMap((keyword) => {
          keyword = expandContractions(keyword);
          return keyword.length > 2 && !/(the|and|for)/.test(keyword) ? keyword.split(' ') : []
        }))]
      })
      if (import.meta.env.VITE_DEBUG) console.log('capitalProjects sites:', sites);
      return sites;
    }
  }
};
