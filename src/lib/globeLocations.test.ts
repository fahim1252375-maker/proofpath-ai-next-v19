import { describe, expect, it } from 'vitest';
import { parseVerifiedUniversityLocations } from './globeLocations';

const valid={id:'u-1',official_name:'Example University',country_code:'gb',city:'Oxford',latitude:51.75,longitude:-1.25,coordinate_source_url:'https://example.edu/location',verification_status:'officially_verified',coordinate_verified_at:'2026-12-01T00:00:00.000Z'};

describe('parseVerifiedUniversityLocations',()=>{
 it('accepts source-backed verified coordinates and normalizes country code',()=>{expect(parseVerifiedUniversityLocations({universities:[valid]})).toEqual([{id:'u-1',name:'Example University',countryCode:'GB',city:'Oxford',latitude:51.75,longitude:-1.25,officialSourceUrl:'https://example.edu/location',verificationStatus:'officially_verified',lastVerifiedAt:valid.coordinate_verified_at}]);});
 it('rejects missing coordinates, source attribution, verification, or review dates',()=>{expect(parseVerifiedUniversityLocations({universities:[{...valid,latitude:undefined},{...valid,coordinate_source_url:undefined},{...valid,verification_status:'unverified'},{...valid,coordinate_verified_at:undefined}]})).toEqual([]);});
 it('rejects invalid ranges and non-HTTPS provenance without inferring a location',()=>{expect(parseVerifiedUniversityLocations([{...valid,latitude:91},{...valid,longitude:181},{...valid,coordinate_source_url:'http://example.edu/location'},{...valid,coordinate_source_url:'https://user:pass@example.edu/location'}])).toEqual([]);});
 it('deduplicates university IDs and sorts actual source records by name',()=>{const second={...valid,id:'u-2',official_name:'Another University'};expect(parseVerifiedUniversityLocations([valid,second,{...valid,official_name:'Wrong duplicate'}]).map(row=>row.name)).toEqual(['Another University','Example University']);});
 it('returns no locations for the current catalogue payload without coordinate provenance',()=>{expect(parseVerifiedUniversityLocations({universities:[{id:'u-1',official_name:'Published University',country_code:'GB',city:'London',website_url:'https://example.edu',verification_status:'officially_verified'}]})).toEqual([]);});
});
