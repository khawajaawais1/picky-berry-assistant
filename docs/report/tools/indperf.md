# 16. Individual Performance

In this section, each member describes their own work in the project in the first person. The notes are personal, so the headings and the length differ between members. The facts in the notes match Sections 14 and 15.

## 16.1 Mohammad Sayeem Sadat Hossain

### Motivation

I joined the project with an interest in how machine learning behaves outside a clean benchmark. Berry picking offered that setting: the data are sparse, the labels are few and the season did not overlap with the course. My role combined project management, quality assurance, ML work and speaking for the team, and I wanted to see whether a plan written in October could hold until the defence on 3 December 2026.

### Delegation

I set up the Asana board and the repository rules early, as 7 people with 7 timetables need a shared place for tasks. Each workstream had a named owner, and I tried to assign tasks by owner rather than by availability in a given week. In the ML work, I ran the pipeline on Kaggle. When Kaggle could not reach the server of the forest maps, I built the zone grid locally instead.

### Communication

I wrote the homework reports and the test plan, so a large part of my communication was written. Weekly meetings and short updates in the chat kept the plan visible. In my experience, a written decision was easier to follow than an agreement made in a meeting that some members had missed.

### Lessons Learned

The project taught me that the plan matters less than how quickly the team notices that the plan has changed. The season-quality model had little data, and the simplest method was the one we shipped. This result was less exciting than a trained model, but it was honest, and it was easier to test and to explain.

## 16.2 Rakibul Hasan Remon

### Motivation

I joined Picky as I wanted to work on a real service with machine learning, and not only on a notebook. In the team, I worked in the ML team on the berry detector. Later I also took the reports, quality assurance on iOS and planning coordination. Currently, I am the person who put this report together.

### Communication

At the start, I worked mostly on the detector research. Then the project moved fast and the work became more about checking that the parts work together. After that, I recorded the iOS Simulator walkthrough and ran the hands-on tests on iOS. I wrote the staging verification of 30 November 2026, where I listed what works and what does not work yet. I tried to write these notes short and clear, as other members had to act on them.

### Ability to Listen

In the business case, I had to listen to the whole team. The market analysis used numbers from public sources, but the user segments and the benefits came from other members. I asked questions until I understood each part, and then I wrote it in the same words for the whole document.

### Lessons Learned

The biggest lesson for me is that testing takes more time than I planned. A feature that works in a test can still fail on a real phone. I also learned that honest status is better than a nice status. When a feature was not ready, we wrote that it was not ready.

## 16.3 Md Salman Hossan Prottoy

### Motivation

My interest in Picky came from the mobile client itself: a map that a picker reads in the forest, on a small screen and often without a signal, places strict limits on what the interface can show. I was responsible for the React Native app from the first screens to the releases, and later also for the admin console that operators use to check reports, accounts and the job queue.

### Willingness to Compromise

The team first planned the app in Flutter. In the second half of October, we moved to React Native with Expo, and the decision was recorded on 20 October 2026. The change meant that part of the early planning had to be repeated, but it also meant that the app, the admin console and the API could share one language, TypeScript. I accepted the change because the shared language reduced the number of tools that 7 people had to learn.

### Delegation and Documentation

As the archivarius of the team, I kept the decision records of the app. By version 0.5.8 there were 75 of them in `app/docs/adr/`. Each record states the context, the decision and its consequences, so that a later reader can see why a screen or a rule looks as it does, and not only what it does. The records also made it easier to hand a task to another member, as the reasons were already written down.

### Lessons Learned

The backend started later than the app, so the first screens were built against stored test data. This order worked only because the data shapes were agreed in writing first. The lesson I take from the project is that a written contract between client and server is worth more than an early integration that nobody has defined.

## 16.4 Hassan Haider Syed

### Motivation

Building the backend has been a journey from understanding the architecture to making each part work together, from accounts and visits to mapping, scoring, feedback and analytics. In the team, I was responsible for the NestJS API, picky-server, with its modules, migrations and job queue.

### Challenges

One of my biggest challenges was getting comfortable with concepts like PostGIS and H3, and understanding how background jobs, ML scores and picker reports affect the final zone score. I also had to adapt as the backend direction changed to NestJS, while keeping the documentation, the migrations, privacy and the tests in sync. I set up the PostgreSQL database with PostGIS on Supabase and reviewed the integration of the ML service into the API.

### Ability to Listen

It took a lot of questions and checking the code step by step. I asked other members how their parts used the API, and I wrote the API documentation with the OpenAPI contracts and Swagger so that they could check the answers themselves.

### Lessons Learned

I now have a much clearer picture of how the pieces fit together. The next time, I would ask my questions earlier and write the contract before the code. That would save time for me and for the members who depend on the API.

## 16.5 Syed Sabih Ahmed Zaidi

### Motivation

Before my master's studies in Artificial Intelligence, I worked as a software engineer in industry. That experience motivated me to take on the parts of Picky that sit between design and running software. I was responsible for the Figma designs of the app screens, and I also worked on Docker, the hosting of the services and the deploy scripts in the repository.

### Communication

A design in Figma is a form of communication. It shows the developers what a screen should do before anyone writes code. I tried to keep the designs close to what the app could really build in the course, so that the team did not spend time on screens that would not ship. For the business idea, I described the user segments and the benefits of the service, which connected the screens to the people who would use them.

### Willingness to Compromise

Some designs changed when they met the real data. For example, a screen that looked clear with sample values needed different labels when the scores came with a confidence level and a ripeness state. I accepted these changes, as the goal was a screen that pickers understand and not a screen that matches the first design.

### Lessons Learned

From industry, I knew that deployment is often left to the end. In this project, I saw again that it should start early. The deploy scripts and the hosting were easier to fix in November than they would have been on the day of the defence.

## 16.6 Awais Amir

### Motivation

My interest in the project was the data. A zone score is only as good as the data behind it, and Picky combines forest inventory maps, weather, satellite vegetation data and a basemap. I was responsible for the data pipelines for these sources, with 28 tests. I also set up the monorepository in October 2026, and I own it on GitHub.

### Delegation

The pipelines and the hosting were separate pieces of work, and I tried to keep them separate. In the cloud work, I hosted the ML service on Render and kept it awake, because a sleeping free-tier service made the first request slow. I also coordinated the app releases on GitHub Releases, so that testers had one place to find a build.

### Communication

What the pipelines showed is more concrete than what we first expected. The weather and satellite pipelines are built and tested, but they are not part of the live score, because there was no berry season during the course to test whether they improve it. I wrote this limit into the documentation instead of presenting the pipelines as part of the score.

### Lessons Learned

Building a pipeline is one task, and showing that its output improves a result is another. The second task needs data that the course period could not provide. The lesson for me is to state what a component has been tested for and what it has not been tested for.

## 16.7 Syed Ali Asmer

### Motivation

In research, the term reasoning often has a technical meaning, where a computer follows formal rules to reach a conclusion. My motivation in Picky was to use this kind of reasoning in a service that ordinary pickers use. I was responsible for the berry ontology and the SPARQL rules, and I built the reasoning module that creates the daily alerts with their reasons.

### Research and Ability to Listen

In order to write the rules, I first had to understand the berries themselves. I studied the berry species, their habitats and their ripening, and I researched the competing services in Finland for the business idea. However, the research alone was not enough. The rules had to fit the scores that the ML team produced and the data that the API stored, so I listened to the other members before I fixed the classes and properties of the ontology.

### Willingness to Compromise

A rule can say that a zone is in its ripe window and has a good site, and that a picker should therefore receive an alert. Such a rule contains no exact numbers, but it gives a clear reason. In some cases I would have preferred richer rules, but the team chose a small set that could be tested and explained. I accepted this choice, as an alert that a picker understands is more useful than a complex rule that nobody can check.

### Lessons Learned

The project showed me that qualitative logic can be useful in a real service when the data is uncertain. It also showed me that the value of a rule depends on whether other people can read it and trust its reason.

