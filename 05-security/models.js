import { Sequelize, DataTypes } from 'sequelize';

const DATABASE_URL =
  process.env.DATABASE_URL ?? 'postgres://postgres@localhost:5432/clinic_sec';

export const sequelize = new Sequelize(DATABASE_URL, {
  define: {
    freezeTableName: true,
    timestamps: false,
  },
  logging: false,
});

export const doctor = sequelize.define('doctor', {
  doctor_id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  last_name: { type: DataTypes.STRING(100), allowNull: false },
  first_name: { type: DataTypes.STRING(100), allowNull: false },
  middle_name: { type: DataTypes.STRING(100), allowNull: true },
  category: { type: DataTypes.STRING(100), allowNull: true },
  work_experience_start_date: { type: DataTypes.DATEONLY, allowNull: false },
  birth_date: { type: DataTypes.DATEONLY, allowNull: false },
  is_dismissed: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
});

export const district = sequelize.define(
  'district',
  {
    district_id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    doctor_id: { type: DataTypes.INTEGER, allowNull: false },
  },
  {
    indexes: [{ unique: true, fields: ['district_id', 'doctor_id'] }],
  }
);

export const schedule = sequelize.define(
  'schedule',
  {
    schedule_id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    doctor_id: { type: DataTypes.INTEGER, allowNull: false },
    district_id: { type: DataTypes.INTEGER, allowNull: false },
    day: { type: DataTypes.STRING(30), allowNull: false },
    time: { type: DataTypes.TIME, allowNull: false },
    end_time: { type: DataTypes.TIME, allowNull: false },
    room_number: { type: DataTypes.INTEGER, allowNull: false },
  },
  {
    indexes: [
      { unique: true, fields: ['doctor_id', 'day', 'time'] },
      { unique: true, fields: ['room_number', 'day', 'time'] },
    ],
  }
);

export const patient_card = sequelize.define('patient_card', {
  card_id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  district_id: { type: DataTypes.INTEGER, allowNull: false },
  last_name: { type: DataTypes.STRING(100), allowNull: false },
  first_name: { type: DataTypes.STRING(100), allowNull: false },
  middle_name: { type: DataTypes.STRING(100), allowNull: true },
  home_address: { type: DataTypes.STRING(500), allowNull: false },
  gender: { type: DataTypes.STRING(20), allowNull: false },
  birth_date: { type: DataTypes.DATEONLY, allowNull: false },
  insurance_number: { type: DataTypes.STRING(50), allowNull: false },
  card_created_at: { type: DataTypes.DATEONLY, allowNull: false },
});

export const visit = sequelize.define(
  'visit',
  {
    visit_id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    card_id: { type: DataTypes.INTEGER, allowNull: false },
    doctor_id: { type: DataTypes.INTEGER, allowNull: false },
    visit_date: { type: DataTypes.DATEONLY, allowNull: false },
    visit_time: { type: DataTypes.TIME, allowNull: false },
    complaints: { type: DataTypes.TEXT, allowNull: true },
    preliminary_diagnosis: { type: DataTypes.TEXT, allowNull: true },
    prescriptions: { type: DataTypes.TEXT, allowNull: true },
    sick_leave: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    sick_leave_start_date: { type: DataTypes.DATEONLY, allowNull: true },
    sick_leave_end_date: { type: DataTypes.DATEONLY, allowNull: true },
  },
  {
    indexes: [
      { unique: true, fields: ['card_id', 'visit_date', 'visit_time'] },
      { unique: true, fields: ['doctor_id', 'visit_date', 'visit_time'] },
    ],
  }
);

doctor.hasMany(district, { foreignKey: 'doctor_id' });
district.belongsTo(doctor, { foreignKey: 'doctor_id' });

district.hasMany(patient_card, { foreignKey: 'district_id' });
patient_card.belongsTo(district, { foreignKey: 'district_id' });

patient_card.hasMany(visit, { foreignKey: 'card_id' });
visit.belongsTo(patient_card, { foreignKey: 'card_id' });

doctor.hasMany(visit, { foreignKey: 'doctor_id' });
visit.belongsTo(doctor, { foreignKey: 'doctor_id' });

schedule.belongsTo(doctor, { foreignKey: 'doctor_id', constraints: false });
schedule.belongsTo(district, { foreignKey: 'district_id', constraints: false });

export async function createSchema() {
  await sequelize.sync({ force: true });

  await sequelize.query(`
    ALTER TABLE schedule
      ADD CONSTRAINT schedule_district_doctor_fk
      FOREIGN KEY (district_id, doctor_id)
      REFERENCES district (district_id, doctor_id)
      ON UPDATE CASCADE
  `);

  await sequelize.query(`
    ALTER TABLE schedule
      ADD CONSTRAINT schedule_end_after_start_chk CHECK (end_time > time)
  `);

  await sequelize.query(`
    ALTER TABLE visit
      ADD CONSTRAINT visit_sick_leave_chk CHECK (
        (sick_leave = FALSE
          AND sick_leave_start_date IS NULL
          AND sick_leave_end_date IS NULL)
        OR
        (sick_leave = TRUE
          AND sick_leave_start_date IS NOT NULL
          AND (sick_leave_end_date IS NULL
               OR sick_leave_end_date >= sick_leave_start_date))
      )
  `);
}
