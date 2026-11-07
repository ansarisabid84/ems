import { Link, useParams } from "react-router-dom";
import { api } from "../api/client";
import { PublicProfile as Profile, ROLE_LABEL } from "../api/types";
import { Avatar } from "../components/Brand";
import { ActivityChart, ChartCard } from "../components/charts";
import Icon, { IconName } from "../components/Icon";
import { Stars } from "./Courses";
import { EmptyState, ErrorNote, formatDate, ROLE_COLOR, Ring, Spinner, StatCard, useLoad } from "../components/ui";

export default function PublicProfile() {
  const { id } = useParams();
  const { data, error, loading } = useLoad(() => api<Profile>(`/api/people/${id}/profile/`), [id]);
  if (loading && !data) return <Spinner />;
  if (error) return <ErrorNote message="This person isn't part of your institution, or no longer exists." />;
  if (!data) return null;
  const color = ROLE_COLOR[data.role];
  const st = data.student;

  return (
    <>
      <div className="card profile-hero" style={{ ["--role" as string]: color }}>
        <div className="ph-banner" />
        <div className="ph-body">
          <div className="ph-avatar">
            <Avatar name={data.name} src={data.avatar} size={104} role={data.role} />
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <h1 className="page-title" style={{ fontSize: 28 }}>{data.name}</h1>
            <div className="ph-line">
              <span className="badge" style={{ color }}>{ROLE_LABEL[data.role]}</span>
              {st?.section && <span className="badge">{st.section}</span>}
              <span className="stat-hint">Joined {formatDate(data.joined)}</span>
            </div>
            {data.bio && <p className="ph-bio">{data.bio}</p>}
            {(data.email || data.phone) && (
              <div className="stat-hint">
                {data.email}{data.email && data.phone ? " · " : ""}{data.phone}
              </div>
            )}
          </div>
          {data.is_me && (
            <Link to="/profile" className="btn">Edit profile</Link>
          )}
        </div>
      </div>

      {st && (
        <>
          <div className="grid cols-4" style={{ marginTop: 14 }}>
            <div className="card stat">
              <div className="stat-label">Level {st.level}</div>
              <div className="hero-row" style={{ marginTop: 6 }}>
                <Ring value={st.points % 100} size={64} label={`L${st.level}`} color="var(--accent)" />
                <div>
                  <div className="stat-value" style={{ fontSize: 24, marginTop: 0 }}>{st.points}</div>
                  <div className="stat-hint">points</div>
                </div>
              </div>
            </div>
            <StatCard label="Class rank" value={`#${st.rank}`} hint={`of ${st.class_size} classmates`} />
            <StatCard label="Streak" value={`${st.streak} day${st.streak === 1 ? "" : "s"}`} hint="Learning in a row" />
            <StatCard label="Lessons done" value={st.lessons} hint="Across all courses" />
          </div>

          <div className="grid cols-2" style={{ marginTop: 14, alignItems: "start" }}>
            <ChartCard title="Last 14 days" sub="Lessons completed and assignments submitted">
              <ActivityChart data={st.activity} />
            </ChartCard>
            <div className="card card-pad">
              <div className="chart-title">Badges · {st.badges.filter((b) => b.earned).length}/{st.badges.length}</div>
              <div className="badge-grid">
                {st.badges.map((b) => (
                  <div key={b.key} className={`badge-tile${b.earned ? " earned" : ""}`} title={b.desc}>
                    <span className="bt-ico"><Icon name={b.icon as IconName} size={22} /></span>
                    <span className="bt-title">{b.title}</span>
                    <span className="bt-desc">{b.desc}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </>
      )}

      {data.teacher && (
        <>
          <div className="grid cols-3" style={{ marginTop: 14 }}>
            <StatCard label="Courses" value={data.teacher.courses.length} />
            <StatCard label="Learners" value={data.teacher.students} hint="Across all courses" />
            <StatCard label="Average rating" value={data.teacher.avg_rating ?? "—"} hint="From student feedback" />
          </div>
          <div className="section-title">Courses</div>
          {data.teacher.courses.length === 0 ? (
            <div className="card"><EmptyState text="No courses yet." /></div>
          ) : (
            <div className="course-grid">
              {data.teacher.courses.map((c) => (
                <Link key={c.id} to={`/courses/${c.id}`} className="card course-card">
                  <div className={`course-cover cover-${c.cover}`}>
                    {!c.published && <span className="badge gold cover-flag">Draft</span>}
                    <span className="cover-glyph">{c.title.charAt(0)}</span>
                  </div>
                  <div className="course-body">
                    <div className="course-title">{c.title}</div>
                    <div className="stat-hint">{c.students} learners</div>
                    <Stars value={c.rating} />
                  </div>
                </Link>
              ))}
            </div>
          )}
        </>
      )}

      <div className="section-title">Community</div>
      <div className="grid cols-3">
        <StatCard label="Posts" value={data.forum.posts} />
        <StatCard label="Replies" value={data.forum.replies} />
        <StatCard label="Accepted answers" value={data.forum.answers} hint="Helped someone solve it" />
      </div>
    </>
  );
}
