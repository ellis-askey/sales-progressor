"use client";
import { ExamplePortfolio } from "@/components/progression/ExamplePortfolio";
import { useState } from "react";
import { ClientForm } from "@/components/progression/ClientForm";
import { ClientFirstLook } from "@/components/progression/ClientFirstLook";
import { FirstLookAccess } from "@/components/agent/first-look/Access";
import { useNotice } from "@/components/agent/first-look/shared";
import { ProgressionOwnerEmptyState } from "@/components/agent/ProgressionOwnerEmptyState";
import { PartnersEmptyState } from "@/components/agent/partners/PartnersEmptyState";
import { RemindersEmptyState } from "@/components/agent/RemindersEmptyState";
import { CommsEmptyState } from "@/components/agent/CommsEmptyState";
import { WelcomeCards } from "@/app/agent/hub/WelcomeCards";
import { FirstLookSkeleton } from "@/components/agent/empty-state/FirstLookSkeleton";
import { WEATHER_BY_ID } from "@/app/dev/components/align/hub/weather-fixtures";
import { HubEmptyState } from "@/components/agent/HubEmptyState";
import { AllFilesEmptyState } from "@/components/transactions/AllFilesEmptyState";
import { ChainsEmptyState } from "@/components/agent/ChainsEmptyState";
import { AutoEmailsEmptyState } from "@/components/agent/AutoEmailsEmptyState";
import { AnalyticsEmptyState } from "@/components/analytics/AnalyticsEmptyState";
import { EnquiriesEmptyState } from "@/components/enquiries/EnquiriesEmptyState";
import { CareFirstLook } from "@/components/focus/client-care/CareFirstLook";
import { InitialSchedule } from "@/components/focus/client-care/Schedule";
import { today } from "@/components/focus/client-care/care";
import { FutureGlassTodo } from "@/components/todos/FutureGlassTodo";
import { CompletionsFirstLook } from "@/components/completions/CompletionsFirstLook";

const emptyTasks: never[] = [];
const agency = ["Agency", "Owner without clients", "Owner with clients"];
export const variants = [
  [...agency, "Team member without clients"],
  ["First task", "Save failure", "Returning user"],
  ["Agency", "Owner without clients", "Awaiting assignment", "Save failure"],
  ["Agency", "Cannot add sales",
    "Save failure", "External progressor", "Setup complete", "Loading"],
  agency,
  ["No sales", "Sales without enquiries"],
  ["No updates"],
  ["No chains"],
  agency,
  ["No sales"],
  [
    "No partners",
    "Broker saved",
    "Solicitor saved",
    "Both saved",
    "Cannot add sales",
  ],
  ["No clients", "Invitation pending", "Client ready"],
  agency,
  ["First client", "Save failure", "Invitation failed"],
];
export function Specimen({
  page,
  state,
  updated,
  addSale,
  review,
}: {
  page: number;
  state: number;
  updated: boolean;
  addSale: () => void;
  review: (p: number) => void;
}) {
  const feedback = useNotice();
  const [days, setDays] = useState(5),
    [busy, wait] = useState(false),
    [failed, fail] = useState(false);
  const [formKey, restart] = useState(0);
  const [editing, edit] = useState(false);
  const [postcode,location] = useState<string|null>(state===3?"BA1 1AA":null);
  const progressor = {
    audience: state ? ("progressor" as const) : ("agency" as const),
    hasClients: state === 2,
  };
  function contents() {
    switch (page) {
      case 0:
        return (
          <RemindersEmptyState
            isOwner={state === 1 || state === 2}
            hasClients={state === 2}
            isAgency={!state}
          />
        );
      case 1:
        return (
          <FutureGlassTodo
            preview
            firstUse={state !== 2}
            tasks={emptyTasks}
            files={[]}
            viewerId="example"
            internal={false}
            canRequest={false}
            failPreview={state === 1}
          />
        );
      case 2:
        return (
          <div className="cc-page">
            <CareFirstLook
              start={state === 1 ? "client" : state === 2 ? "assigned" : "sale"}
              interval={days}
              onFrequency={() => edit(true)}
              inline={
                <>
                  <InitialSchedule
                    key={days}
                    interval={days}
                    day={today}
                    busy={busy}
                    save={async (value) => {
                      wait(true);
                      await new Promise((r) => setTimeout(r, 400));
                      wait(false);
                      if (state === 3 && !failed) {
                        fail(true);
                        return;
                      }
                      fail(false);
                      setDays(value);
                      feedback("Schedule saved", () => setDays(days));
                    }}
                  />
                  {failed && (
                    <p role="alert">Couldn’t save. Try saving again.</p>
                  )}
                </>
              }
            />
            {editing && (
              <InitialSchedule
                day={today}
                interval={days}
                busy={false}
                save={(n) => {
                  setDays(n);
                  edit(false);
                  feedback("Schedule saved");
                }}
              />
            )}
          </div>
        );
      case 3:
        if(updated){
          if(state===4)return <FirstLookSkeleton hub/>;
          const agency = state===0 || state===3;
          return <WelcomeCards
            preview={{explore:()=>review(4),schedule:setDays,location}}
            userId="sample" greeting="Good morning, Alex 👋" demo={agency}
            action={state===1?null:state===2?{title:"Add your first agency",href:"/agent/clients"}:{title:"Add your first sale",href:"/agent/transactions/new"}}
            steps={[
              {title:"Account created",done:true},
              {title:"Add your phone number",phone:true,done:state===3},
              ...(agency?[{title:"Set up email",href:"/agent/account/connections",done:state===3}]:[])
            ]}
            care={state===1?null:{day:today,interval:days}}
            postcode={postcode}
            weather={postcode ? WEATHER_BY_ID.clear : {status:"no-location"}}
            agenda={state!==1 && <FutureGlassTodo hub preview firstUse tasks={emptyTasks} files={[]} viewerId="example" internal={false} canRequest={false}/>}
          />;
        }
        return (
          <HubEmptyState
            userId="preview"
            previewDemo={() => review(4)}
            canCreateSale={state !== 1}
            progressorName={state === 2 ? "your progressor" : null}
          />
        );
      case 4:
        return <AllFilesEmptyState {...progressor} previewDemo={() => feedback("Demo sale preview only")} />;
      case 5:
        return <EnquiriesEmptyState hasSales={!!state} />;
      case 6:
        return <CommsEmptyState />;
      case 7:
        return <ChainsEmptyState />;
      case 8:
        return <AnalyticsEmptyState {...progressor} previewDemo={() => feedback("Demo analytics preview only")} />;
      case 9:
        return <AutoEmailsEmptyState />;
      case 10:
        return (
          <PartnersEmptyState
            preview
            canCreateSale={state !== 4}
            failOnce={state===5} allFirms={[{id:"firm",name:"Example Legal"},{id:"maple",name:"Maple Law"}]}
            initialBroker={
              state === 1 || state === 3
                ? {
                    firmId: "broker",
                    firmName: "Example Mortgage Advice",
                    firmWebsite: null,
                    contactName: "Alex Green",
                    contactEmail: "alex@example.com",
                    contactPhone: "07700 900123",
                    defaultReferralFeePence: null,
                    defaultReferralFeeVat: "plus",
                  }
                : null
            }
            initialRecommended={
              state === 2 || state === 3
                ? [
                    {
                      firmId: "firm",
                      firmName: "Example Legal",
                      defaultReferralFeePence: null,
                      defaultReferralFeeVat: "plus",
                    },
                  ]
                : []
            }
          />
        );
      case 11:
        return (
          <ProgressionOwnerEmptyState
            stage={{
              total: state ? 1 : 0,
              pending: state === 1 ? 1 : 0,
              sampleName: state ? "Example Estates" : null,
            }}
          />
        );
      case 13:
        return (
          <div className="cp-root" data-appearance="futureglass">
            <ClientForm key={formKey} demo={state === 1 ? "failure" : state === 2 ? "partial" : "ready"}
              firstLayout={(controls,address) => <ClientFirstLook controls={controls} preview={<ExamplePortfolio address={address}/>} />}
              complete={outcome => {
                feedback(outcome === "partial" ? "Client added, invitation not sent" : outcome === "requested" ? "Connection requested" : "Client added");
                restart(n => n + 1);
              }} />
          </div>
        );
      case 12:
        return (
          <CompletionsFirstLook
            isBusinessOwner={!!state}
            ownerNeedsSale={state === 2}
          />
        );
    }
  }
  return (
    <FirstLookAccess enabled={updated}>
      <div
        className="fl-specimen"
        onClickCapture={(e) => {
          const el = (e.target as Element).closest("a,button");
          if (!el) return;
          const link = el.getAttribute("href");
          if (el.closest(".fl-tour")) return;
          const label = el.textContent?.trim() ?? "";
          if (
            link !== null ||
            (page === 3 && el.closest(".est-footer"))
          ) {
            e.preventDefault();
            e.stopPropagation();
            if (link === "/agent/transactions/new") addSale();
            else if (link === "/agent/clients") review(13);
            else if (link?.includes("view=todo")) review(1);
            else feedback(label + " (preview only)");
          }
        }}
      >
        {contents()}
      </div>
    </FirstLookAccess>
  );
}
