/** @jest-environment node */

import { buildLowerData, buildPipelineReports } from "@/app/dev/components/align/hub/lower/adapter";

const health = { medianDaysToExchange: 65, within12WeekPct: 73, weeklyExchanges: [0, 2, 1] };
const raw = {
  health,
  forecast: [{ label: "This wk", count: 1, isCurrentWeek: true, feesPence: 123450,
    files: [{ address: "1 Sample Street", feePence: 123450 }] }],
  serviceSplit: { selfManaged: 3, outsourced: 1, feeOutsourcedPence: 8900, topAgencies: [{name:"Example",count:1}] },
};
const agency = { isAdmin:false, isBusinessOwner:false, isExternalProgressor:false, showServiceSplit:true };

test("Analytics carries the same exchange windows and strips internal service figures for agency viewers", () => {
  const reports = buildPipelineReports(raw, agency);
  expect(reports.health).toEqual(health);
  expect(reports.insight).toMatchObject({ selfManaged:3, outsourced:1, feeOutPence:null, topAgencies:null });
  expect(reports.forecast).toMatchObject({forecastTotal:1, weeks:[{feeLabel:"£1,234.50"}]});
  expect(buildPipelineReports(raw, {...agency,isAdmin:true}).insight).toMatchObject({
    feeOutPence:8900, topAgencies:raw.serviceSplit.topAgencies,
  });
});

test("External progressors have no service split and only owners see forecast fees", () => {
  const flags = {...agency, isExternalProgressor:true, showServiceSplit:false};
  const reports = buildPipelineReports(raw, flags);
  expect(reports.insight).toBeNull();
  expect(reports.forecast?.weeks[0]).toMatchObject({feeLabel:null, files:[{feeLabel:null}]});
  expect(reports.forecast?.weeks[0].compactFeeLabel).toBeUndefined();
  expect(buildPipelineReports(raw, {...flags,isBusinessOwner:true}).forecast?.weeks[0].files[0].feeLabel).toBe("£1,234.50");
});

test("A failed forecast leaves the other reports usable and the Hub has no report dependencies", () => {
  expect(buildPipelineReports({...raw,forecast:null}, agency)).toMatchObject({forecast:null,health,insight:{outsourced:1}});
  const hub = buildLowerData({stages:null, stats:null, activity:[], wins:null, signedSamplePhotos:{}}, agency);
  expect(hub).toMatchObject({forecast:null,insight:null,activity:{items:[]}});
});
