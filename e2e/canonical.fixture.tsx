import { createRoot } from "react-dom/client";
import { HubAttentionTabsSpecimen } from "@/app/dev/canonical/HubAttentionSpecimens";
import { useState } from "react";
import { CollectionFilterGroup, CollectionFilterMenu, CollectionSortMenu } from "@/components/ui/CollectionMenus";
import { Checkbox } from "@/components/ui/Checkbox";
import { Popover, PopoverMenuItem } from "@/components/ui/Popover";
import { TodaysDiaryCard } from "@/app/dev/components/align/hub/TodaysDiaryCard";
import { CombinedAttentionCard } from "@/app/dev/components/align/hub/CombinedAttentionCard";
import { WeatherColumn } from "@/app/dev/components/align/hub/WeatherCard";
import { ForecastCard } from "@/app/dev/components/align/hub/lower/LowerWorkspace";
import { LOWER_POPULATED, LOWER_EMPTY } from "@/app/dev/components/align/hub/lower/fixtures";
import { ClientPortfolioCard } from "@/app/dev/components/align/hub/lower/ClientPortfolioCard";
import { CLIENT_PORTFOLIO_MANY, CLIENT_PORTFOLIO_MEMBER, CLIENT_PORTFOLIO_OWNER, CLIENT_PORTFOLIO_ZERO } from "@/app/dev/canonical/client-portfolio-fixtures";
import { DIARY, SURVEYS, makeSimCallbacks } from "@/app/dev/components/align/hub/fixtures";

const root = document.getElementById("fixture")!;
const params = root.dataset;

const callbacks = makeSimCallbacks({ mode: params.fail === "true" ? "fail" : "succeed" });
function ClientFixture() {
  const [portfolio, setPortfolio] = useState(params.member ? CLIENT_PORTFOLIO_MEMBER
    : params.many ? CLIENT_PORTFOLIO_MANY : params.zero ? CLIENT_PORTFOLIO_ZERO : CLIENT_PORTFOLIO_OWNER);
  return <>
    {params.edit && <button type="button" onClick={() => setPortfolio(CLIENT_PORTFOLIO_MANY)}>Change client data</button>}
    <ClientPortfolioCard portfolio={params.fail || params.loading ? null : params.empty === "true" ? { ...portfolio, rows: [] } : portfolio}
      loading={!!params.loading} loadingOwner={!params.member} onRetry={params.fail ? () => {} : undefined} />
  </>;
}
function CollectionMenusFixture() {
  const [sort, setSort] = useState("recent");
  const [checked, setChecked] = useState(false);
  return <div style={{ position: "absolute", right: 8, bottom: 8, display: "flex", gap: 8 }}>
    <CollectionSortMenu options={[{ key: "recent", label: "Recent" }, { key: "disabled", label: "Unavailable", disabled: true },
      { key: "name", label: "Name" }]} selected={sort} active={sort !== "recent"} onSelect={setSort} />
    <CollectionFilterMenu title="Filter files" count={checked ? 1 : 0} onClear={() => setChecked(false)}>
      <CollectionFilterGroup title="Status"><Checkbox label="Overdue" checked={checked} onChange={setChecked} /></CollectionFilterGroup>
    </CollectionFilterMenu>
  </div>;
}
createRoot(root).render(params.composition === "diary"
  ? <TodaysDiaryCard events={params.empty === "true" ? [] : DIARY} cb={callbacks} persistDismissals={params.persist === "true"} dateISO="2026-12-10" />
  : params.composition === "hub-tabs" ? <HubAttentionTabsSpecimen />
  : params.composition === "attention"
    ? <CombinedAttentionCard attention={[]} enquiries={[]} surveys={Array.from({ length: 7 }, (_, index) => ({
        ...SURVEYS[index % SURVEYS.length], id: `fixture-survey-${index}`, address: `${index + 1} Survey Lane, Bath`,
      }))} cb={callbacks} />
  : params.composition === "weather"
    ? <WeatherColumn state={{ status: params.fail === "true" ? "error" : "no-location" }}
        onSaveLocation={async () => ({ ok: false, error: "Postcode not found" })} onRetry={() => {}} />
  : params.composition === "forecast"
    ? <ForecastCard f={params.fail === "true" ? null : params.empty === "true" ? LOWER_EMPTY.forecast : LOWER_POPULATED.forecast} />
  : params.composition === "clients" ? <ClientFixture />
  : params.composition === "collection-menus" ? <CollectionMenusFixture />
  : <div style={{ position: "absolute", right: 8, bottom: 8 }}>
      <Popover placement="bottom-end" focusFirstOnKeyboardOpen trigger={<button type="button">Open actions</button>}>
        <PopoverMenuItem>Inspect fixture</PopoverMenuItem>
      </Popover>
    </div>);
