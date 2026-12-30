import type { AccessDestinationCard } from "@/features/navigation/access-directory";
import type { GuideStep } from "./guided-tour";

// Keys describe artwork and help only. The server supplies every link and label.
const scenes = ["heavens", "realms", "worlds", "admin", "commons", "convergence", "shop"];

export function sceneFor({ key }: AccessDestinationCard) {
  return scenes.find(name => name === (key === "crossroads" ? "commons" : key));
}

export function displayOrder(card: AccessDestinationCard) {
  const scene = sceneFor(card);
  return scene ? scenes.indexOf(scene) : scenes.length;
}

const help: Record<string, string> = {
  heavens: "Start a Campaign or prepare the people, creatures and equipment your group will meet. Open Races or Skills to browse your libraries.",
  realms: "Start here to create a Character, spend experience or prepare a Spellbook for your next adventure.",
  worlds: "Check invitations here to open a shared World. Your access depends on what its owner shared. For Worlds you manage, use Atlas to make maps and place settlements.",
  admin: "Manage accounts, permissions, official content and the website appearance. Check the account or setting before saving changes.",
  crossroads: "Meet other members of the community and join conversations in The Commons.",
  convergence: "Join an adventure as a Player or prepare and run a session as the G.O.D. Choose the Campaign you want to play.",
};

export function cardGuide(card: AccessDestinationCard & { tip?: string }): GuideStep {
  return {
    target: "card-" + card.key,
    title: card.title,
    content: <>
      <p><strong>{card.subtitle}</strong></p>
      <p>{card.tip ?? help[card.key] ?? card.description}</p>
    </>,
  };
}

export function dashboardTour(cards: AccessDestinationCard[]): GuideStep[] {
  return [
    { target: "welcome", title: "Welcome to Serrian Tide", content: "These are the paths available to your account. Select a card to enter, or its question mark to learn more." },
    { target: "my-account", title: "Profile", content: "Open your profile to review your account and save recovery codes." },
    ...cards.map(cardGuide),
    { target: "page-guidance", title: "Help with this page", content: "Find help with accounts and access here. Look for this button on other pages for help with the task at hand." },
    { target: "start-tour", title: "You’re ready to explore", content: "Choose Take a Tour to replay this guide. The motion button pauses the artwork." },
  ];
}
