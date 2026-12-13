# Pulse2BP

**Estimating blood pressure from a fingertip pulse signal · Break Through Tech AI Studio × Microsoft**

---

### 👥 **Team Members**

| Name                | GitHub Username | Role / Contribution |
|---------------------|-----------------|---------------------|
| Clarisse Iradukunda | @Clarisse-I     | Model selection, hyperparameter tuning, model training and optimization |
| Hir Bhatt           | @Hir-11         | Model evaluation, performance analysis, results interpretation |
| Mashrafee Aryan     | @MashrafeeAryan | Pipeline integration, team coordination, dataset structure, train/test design |
| Sofial Alvazzi      | @sofiaal1       | Data exploration, visualization, overall project coordination |
| Sushmita Musunuri   | @sushmitam112   | Data collection, exploratory data analysis (EDA), dataset documentation |
| Vanesa Aguay Guerra | @vaguay | Signal segmentation, SBP/DBP label extraction, preprocessing support |
| Zaina Qadan         | @zaina778       | Data preprocessing, feature engineering, data validation | 
| Omar Soltan         | @omsoltan       | 


---

## 🎯 **Project Highlights**

- Estimate systolic (SBP) and diastolic (DBP) blood pressure from a fingertip pulse signal.
- Compare XGBoost and Extra Trees with a simple training-median baseline. Also, looked into deep learning architectures.
- XGBoost scored **11.60 mmHg SBP MAE** and **6.04 mmHg DBP MAE** on the 30-second test windows. [Final notebook](notebooks/final.ipynb)

---

## 👩🏽‍💻 **Setup and Installation**

1. Clone or download the repository and open a terminal at its root.
2. Install the packages with `python -m pip install -r requirements.txt`.
3. Download and extract `Part_1.mat` through `Part_4.mat` into the repository's `data/` folder. [UCI dataset](https://archive.ics.uci.edu/dataset/340/cuff+less+blood+pressure+estimation)
4. Run `jupyter notebook`, open `notebooks/final.ipynb`, and run the cells in order. Full training can take substantial CPU time.

---

## 🏗️ **Project Overview**

Pulse2BP is an educational prototype built for the Microsoft challenge in Break Through Tech AI Studio. It shows how machine learning can use an optical pulse signal (PPG) to estimate blood pressure.

**Motivation and goal:** measuring blood pressure normally needs a cuff, but PPG sensors are cheap and already built into pulse oximeters, watches and phone cameras. Our goal is a reproducible, end-to-end pipeline that predicts SBP and DBP from PPG and compares models against a baseline. It is an educational prototype, not a medical device.

**Relevance to Microsoft:** the challenge supports Microsoft's focus on responsible, accessible AI. It gives hands-on experience with real health sensor data and an honest look at the limits of health ML.

---

## 📊 **Data Exploration**

### Dataset

The UCI dataset contains synchronized fingertip PPG, arterial blood pressure (ABP), and ECG sampled at 125 Hz. The four raw files are in MATLAB format. [UCI dataset](https://archive.ics.uci.edu/dataset/340/cuff+less+blood+pressure+estimation)

It contains 4 files (3.4 GB) with 3,000 ICU recordings each, 12,000 in total. Each recording is a table with one row per sample and three columns (PPG, ABP, ECG).

### Data Exploration

We checked recording lengths and plotted examples of the three signals. [Data exploration graphs](results/README.md)

### Data Preprocessing

We split the recordings into windows, filter the PPG, and extract pulse features. The high and low points of the matching ABP waveform provide the SBP and DBP labels.

**Assumptions:** the ABP is treated as the true blood pressure. Labels use the median peak and trough so that one bad beat cannot shift them. Recordings stand in for patients, since there are no patient IDs.

### Initial EDA Insights

Recording lengths vary, so we use fixed windows for training. Flat or noisy PPG windows can hide the pulse shape and are screened during preprocessing.

![PPG, ABP, and ECG examples from the four files](results/graphs/signal_examples.png)

*Five seconds of PPG, ABP and ECG from each file. Each PPG pulse lines up with an ABP pressure wave, whose peaks and troughs become the SBP and DBP labels.*

![Recording lengths across the four files](results/graphs/recording_lengths.png)

*Recordings range from under 10 seconds to 10 minutes. About 2,400 are shorter than 30 seconds and give no 30-second window.*

---

## 🧠 **Model Development**

XGBoost is our final model. One regressor predicts SBP and another predicts DBP. Both use pulse measurements, waveform patterns, and earlier PPG windows from the same recording. We compare XGBoost with Extra Trees and a baseline that predicts the median BP from training.

We keep each recording in one split and check for duplicate inputs across splits. We use validation data to choose settings, then report test results for all three approaches.

**Why these methods:** gradient-boosted trees work well on tabular features, train quickly on a CPU, and show which features matter. Extra Trees is a strong comparison that needs little tuning. The training median shows what a model can do with no information from the pulse.

**Training:** recordings are split 70 / 15 / 15 into train, validation and test. XGBoost stops adding trees when validation MAE stops improving.

### Code Highlights

| File / function | What it does |
| --- | --- |
| [`notebooks/final.ipynb`](notebooks/final.ipynb) | Final pipeline: raw files → features → split → models → results |
| `process_part`, `pressure_label` | Cut recordings into windows, clean the PPG, and label SBP/DBP from the ABP |
| `extract_features`, `beat_template` | Measure pulse timing and the median beat shape |
| `split_recordings` | Keep each recording in a single split |
| `train_and_score` | Train XGBoost and Extra Trees and report test MAE/RMSE |

---

## 📈 **Results & Key Findings**

All three approaches below used the same 12,523 test windows, each 30 seconds long. Mean absolute error (MAE) measures the average size of a prediction error.

| Model | SBP MAE | DBP MAE |
| --- | ---: | ---: |
| Training median | 18.29 mmHg | 8.59 mmHg |
| Extra Trees | 12.49 mmHg | 6.62 mmHg |
| XGBoost | **11.60 mmHg** | **6.04 mmHg** |

Section 4 compares the models in a chart and table. Section 5 shows which pulse features XGBoost used most. [Final notebook](notebooks/final.ipynb) · [Results guide](results/README.md)

---

## 💬 **Discussion & Reflection**

- **What worked:** XGBoost cut the baseline error by about a third, and pulse-shape features mattered most. Splitting by recording kept the test results honest.
- **What didn't:** the error is still well above the ±5 mmHg that cuff standards require, and no single feature predicted BP well on its own.
- **Why:** PPG measures blood volume, not pressure. The link between the two differs from person to person, and the data has no per-person calibration.

---

## 🚀 **Next Steps**

The dataset identifies recordings. Patient IDs are unavailable. A dataset with patient IDs would let us check how well the model works for people it has never seen. Testing on another device would show how well the model transfers to a different PPG sensor.

---

## 📝 **License**

Pulse2BP is released under the [MIT License](LICENSE).

---

## 📄 **References**

- [UCI Cuff-Less Blood Pressure Estimation dataset](https://archive.ics.uci.edu/dataset/340/cuff+less+blood+pressure+estimation)
- [Challenge project overview](docs/Challenge-Project-Overview.md)
- [XGBoost paper](https://arxiv.org/abs/1603.02754)

---

## 🙏 **Acknowledgements**

Thanks to the Microsoft challenge team and the Break Through Tech AI Studio coaches for supporting this project.
