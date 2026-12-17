import {agencyPath,agencyTab,sectionFor,settings,type Tab} from "@/lib/progression/agency-navigation";
const base="/agent/clients/example";
const all:Tab[]=["Overview","Sales","Fees & invoices","Reports",...settings];
it.each(all)("round trips %s",tab=>{
  const url=new URL(agencyPath(base,tab),"http://localhost");
  expect(url.pathname).toBe(base);
  expect(agencyTab(url.searchParams)).toBe(tab);
});
it.each([["branding","Branding"],["people","People"],["access","Access"],["branding&brand=sender","Communications"],["branding&inbound=error","Communications"],["branding&outlook=connected","Communications"]])("resolves legacy %s",(url,expected)=>{
  const tab=agencyTab(new URLSearchParams("tab="+url));
  expect(tab).toBe(expected);
  expect(sectionFor(tab)).toBe("Agency settings");
});
