export const cachedFetch = async (url: string, ttl: number = 3600000) => {
  const cacheKey = `req_cache_${url}`;
  
  try {
    const cached = localStorage.getItem(cacheKey);
    if (cached) {
      const { data, timestamp } = JSON.parse(cached);
      if (Date.now() - timestamp < ttl) {
        return data;
      }
    }
  } catch (e) {
    console.warn('Cache read error', e);
  }

  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Fetch failed with status: ${response.status}`);
  }
  
  const data = await response.json();
  
  try {
    localStorage.setItem(cacheKey, JSON.stringify({
      data,
      timestamp: Date.now()
    }));
  } catch (e) {
    console.warn('Cache write error', e);
  }
  
  return data;
};
