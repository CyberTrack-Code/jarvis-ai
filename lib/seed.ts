import type { DatabaseSync } from "node:sqlite";
import { bridges, demoDay, planTemplate } from "./domain.ts";
import { shiftDay } from "./dates.ts";

export function seed(db: DatabaseSync, today: string) {
  const addEvent = db.prepare("INSERT INTO schedule_events (day,time,title,icon,done) VALUES (?,?,?,?,?)");
  [...planTemplate, ["20:00", "Plan Tomorrow", "calendar"]].forEach(([time,title,icon], index) => {
    addEvent.run(demoDay, time, title, icon, Number(index < 4));
  });
  addEvent.run(shiftDay(today,1),"10:00","Team Meeting","calendar",0);

  db.prepare("INSERT INTO memory_entries(text,hud) VALUES (?,1)").run("Start the day with movement and protect a block of deep work.");
  const chat = db.prepare("INSERT INTO chat_messages(role,text,plan,day) VALUES (?,?,?,?)");
  chat.run("user", "Plan My Day For Tomorrow.", null, null);
  chat.run("assistant", "Here’s your plan for tomorrow", JSON.stringify(planTemplate.map(([time,title,icon]) => ({time,title,icon}))), shiftDay(today, 1));
  chat.run("user", "Also, what’s the weather?", null, null);
  chat.run("assistant", "Your local weather snapshot is 72° and sunny.", null, null);
  const fitness = db.prepare("INSERT INTO fitness_logs(day,time,title,kind,minutes,steps,calories,miles) VALUES (?,?,?,?,?,?,?,?)");
  fitness.run(today,"00:00","Daily activity","baseline",623,1632,40,0);
  fitness.run(today,"06:20","Strength Training","Strength",45,600,220,0);
  fitness.run(today,"08:42","Morning Run","Run",52,6200,360,4.2);
  fitness.run(shiftDay(today,-1),"18:00","Yoga","Yoga",20,0,55,0);
  const month = today.slice(0,7);
  const tx = db.prepare("INSERT INTO transactions(day,title,category,cents,kind) VALUES (?,?,?,?,?)");
  for (const [day,title,category,cents,kind] of [
    [`${month}-01`,"Opening balance","Income",1146032,"opening"],
    [`${month}-01`,"Savings contribution","Savings",-37200,"expense"],
    [`${month}-01`,"Index funds","Investments",-24800,"expense"],
    [`${month}-01`,"Essentials","Needs",-116317,"expense"],
    [`${month}-01`,"Lifestyle","Wants",-47141,"expense"],
    [today,"Online Purchase","Wants",-9899,"expense"],
    [today,"Grocery Store","Needs",-12643,"expense"],
    [today,"Salary","Income",350000,"income"],
  ] as const) tx.run(day,title,category,cents,kind);
  const project = db.prepare("INSERT INTO projects(title,progress,icon,note,updated) VALUES (?,?,?,?,?)");
  project.run("OceanLoop AI Platform",65,"waves","Complete the platform’s first integrated milestone.",today);
  project.run("Design System",40,"palette","Document the typography and component patterns.",today);
  project.run("Mobile App",20,"smartphone","Prepare the onboarding flow.",today);
  project.run("Marketing Website",15,"megaphone","Outline the launch pages.",today);
  db.exec("INSERT INTO project_updates(project_id,day,progress) SELECT id,updated,progress FROM projects");
  const goal = db.prepare("INSERT INTO goals(title,progress,icon,note,updated) VALUES (?,?,?,?,?)");
  goal.run("Build Financial Freedom",69,"coins","Build a dependable savings buffer.",today);
  goal.run("Travel The World",45,"plane","Plan the next trip.",today);
  goal.run("Get In The Best Shape",80,"dumbbell","Keep a consistent training schedule.",today);
  goal.run("Launch My Dream Project",30,"rocket","Ship a version people can try.",today);
  db.exec(`INSERT INTO milestones(goal_id,title,current,target,icon) VALUES
    (1,'Reach $10,000 Savings',2,10,'trophy'),(3,'Complete 5K Run',1,1,'check'),(4,'Launch Website',0,1,'file')`);
  const contact = db.prepare("INSERT INTO contacts(name,category,status,recent,note) VALUES (?,?,?,?,?)");
  for (const values of [
    ["Alex","Friends","Online","2m ago","Catch up about the weekend hike."],
    ["Taylor","Friends","Active","2m ago","Share the book recommendation."],
    ["Jordan","Friends","Active","8h ago","Ask about the new role."],
    ["Casey","Friends","Offline","3h ago","Check in next week."],
    ["Riley","Friends","Offline","2h ago","Plan a coffee catch-up."],
    ["Mom","Family","Active","1h ago","Sunday family call."],
    ["Sam","Partner","Online","Now","Plan Friday dinner."],
    ["Morgan","Community","Offline","Yesterday","Coordinate the next volunteer day."],
  ] as const) contact.run(...values);
  db.exec(`INSERT INTO smart_home_devices VALUES
    ('lights','Lights',1),('thermostat','Thermostat',72),('security','Security',1),
    ('music','Music',1),('door','Front Door',1),('garage','Garage',1);
    INSERT INTO notifications(category,text,recent,read,important) VALUES
    ('System','Your Home Is Secure','3h ago',1,0),('Money','Salary Deposited','2h ago',0,0),
    ('Fitness','You Reached Your Step Goal!','1h ago',0,0),('Project','Project Updated','32m ago',0,0),
    ('Messages','Alex: Sounds Good!','12m ago',0,0),('Calendar','Team Meeting At 10:00 AM','2m ago',0,1);
  `);
  const setting = db.prepare("INSERT INTO preferences(name,value) VALUES (?,?)");
  setting.run("weather", JSON.stringify({ degrees:72, condition:"Sunny", observed:"Demo snapshot" }));
  setting.run("budget","250000");
  setting.run("balanceBaseline","1109362");
  setting.run("balanceBaselineMonth",month);
  const bridge = db.prepare("INSERT INTO bridge_receipts(name,records,imported) VALUES (?,0,'')");
  for (const name of bridges) bridge.run(name);
}
