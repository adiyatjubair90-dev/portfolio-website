-- =====================================================================
-- Portfolio CMS — seed with the content currently on the website
-- Run once after 01_schema.sql. Each block only inserts when its table is
-- empty, so re-running never duplicates or overwrites your edits.
--
-- About Me formatting: a blank line starts a new paragraph and
-- **double asterisks** make text bold (shown in the accent colour).
-- =====================================================================

insert into public.about (id, description)
values (1,
'I''m a 2nd year Software Engineering student at **Ontario Tech University**, maintaining a **CGPA of 4.0/4.3**, pursuing my degree from September 2024 to June 2028. With a strong passion for programming, project management/design, I''m enthusiastic about learning new technical skills and solving problems.

I believe that learning is an infinite process. My goal is to contribute to meaningful projects that combine technical skills with creative design, while growing as a software engineer through hands-on experience and teamwork.')
on conflict (id) do nothing;

insert into public.skills (name, category, display_order)
select v.name, v.category, v.ord
from (values
    ('Java', 'languages', 1), ('JavaScript', 'languages', 2), ('SQL', 'languages', 3),
    ('Python', 'languages', 4), ('C++', 'languages', 5), ('HTML/CSS', 'languages', 6),
    ('PHP', 'languages', 7), ('Lua', 'languages', 8),

    ('MySQL', 'tools', 9), ('Pygame', 'tools', 10), ('Matplotlib', 'tools', 11),
    ('Figma', 'tools', 12), ('Microsoft Azure', 'tools', 13), ('MATLAB', 'tools', 14),
    ('SolidWorks', 'tools', 15), ('AutoCAD', 'tools', 16), ('TinkerCAD', 'tools', 17),
    ('VS Code', 'tools', 18), ('Arduino', 'tools', 19), ('WAMP', 'tools', 20),
    ('Adobe', 'tools', 21), ('Microsoft', 'tools', 22),

    ('Discrete Mathematics ELEE2110U', 'coursework', 23),
    ('Electrical Engineering Fundamentals ELEE2200U', 'coursework', 24),
    ('Engineering Design ENGR1025U', 'coursework', 25),
    ('Linear Algebra MATH1850U', 'coursework', 26),
    ('Object Oriented Programming SOFE2710U', 'coursework', 27),
    ('Statistics & Probability STATS2800U', 'coursework', 28),
    ('Web Programming SOFE2800U', 'coursework', 29),
    ('Data Structures 2715U', 'coursework', 30),
    ('Intro to AI 3720U', 'coursework', 31),
    ('Software Design & Architecture 3650U', 'coursework', 32),
    ('Design & Analysis of Algorithms 3770U', 'coursework', 33)
) as v(name, category, ord)
where not exists (select 1 from public.skills);

-- Each line of the description is shown as its own paragraph.
-- NOTE: the current site does not show a job title for CNL — check the
-- position below and edit it from the dashboard if needed.
insert into public.experiences (company_title, position, description, company_logo_url, display_order)
select
    'Canadian Nuclear Laboratories',
    'Summer Student',
    'Assisted in developing the Canadian Nuclear Learning Centre platform.
Developed the internal and external website for the Academic Partnership Program.
Organized the annual Summer Student Exhibition throughout the summer term for over 30 summer students.
Led experiential site visits for several universities. Assisted with logistics and visited a variety of nuclear facilities.',
    'https://www.cnl.ca/wp-content/uploads/2020/05/logo-canadian-nuclear-laboratories-footer.png',
    1
where not exists (select 1 from public.experiences);

insert into public.projects (title, description, banner_url, repository_url, report_url, technologies, display_order)
select v.title, v.description, v.banner_url, v.repository_url, v.report_url, v.technologies, v.ord
from (values
    ('Taskly – Task Manager Website',
     'A full-stack web application that allows users to log in and manage tasks for schoolwork, extracurriculars, and personal errands. Features user authentication, task CRUD operations, and a clean, intuitive interface.',
     'assets/images/taskly.png',
     'https://github.com/adiyatjubair90-dev/Taskly-TaskManager-Website',
     null,
     array['Figma', 'WAMP', 'MySQL', 'HTML/CSS', 'JavaScript', 'PHP'],
     1),
    ('Sumo Robot Design',
     'Designed, programmed, and constructed a competitive sumo robot using embedded systems and mechanical design principles. The robot features advanced sensor integration and autonomous decision-making capabilities.',
     'assets/images/sumorobot.jpeg',
     null,
     null,
     array['Arduino', 'C/C++', 'AutoCAD'],
     2),
    ('Smart Temperature Fan System',
     'A virtual fan system that dynamically adjusts fan speed and displays system information based on environmental temperature input. Demonstrates real-time sensor data processing and control logic.',
     'assets/images/smartfan.png',
     'https://github.com/adiyatjubair90-dev/Smart-Temperature-Fan-System',
     null,
     array['Arduino', 'C/C++', 'TinkerCAD'],
     3),
    ('Scissor Lift 3D Model',
     'A detailed 3D model of a scissor lift mechanism designed using CAD software. The model demonstrates mechanical design principles, assembly techniques, and engineering visualization skills.',
     'assets/images/scissorlift.png',
     null,
     'assets/scissorlift.pdf',
     array['SolidWorks', '3D Modelling', 'CAD', 'Engineering Drawing'],
     4)
) as v(title, description, banner_url, repository_url, report_url, technologies, ord)
where not exists (select 1 from public.projects);
