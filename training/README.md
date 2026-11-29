# Continue CureWise model training

Upload CureWise_Continue_Training.ipynb to Kaggle, enable a GPU, and attach your aligned-mixed-model backup, curewise-reviewed-dataset-3, and curewise-prescription-datasets. Run the install cell, restart the kernel if needed, then run the training cell. It begins training after baseline evaluation. It prints detected label columns and stops if the original dataset schema or image paths are ambiguous.

The current laptop has no CUDA GPU. No training has been started locally. This notebook is not connected to a remote Kaggle session; execution must be started there.

The run uses full available RxHandBD handwriting replay and verified dataset-3 crops at a low learning rate. Unrepaired synthetic CSV labels are deliberately excluded. Set REPLAY_TRAIN_CSV and REPLAY_VALIDATION_CSV to preserved historical manifests when available. Otherwise the notebook reconstructs a development split from the original training labels, which may overlap prior training exposure and must not be called an independent benchmark.

Corrected ForMaskedLMLoss is applied after loading the model. A new checkpoint is retained only when both development sets avoid regression and at least one improves. The baseline is saved first and retained if all epochs fail this gate. Test data are not loaded. Synthetic performance is not re-evaluated, so a retained checkpoint still needs the repaired synthetic validation set checked before replacing the app model. Nothing automatically changes the running app.

Eleven unique dataset-3 training crops remain insufficient to promise broad real-prescription improvement. Add more independently human-verified word crops to the training manifest while preserving source-group separation. Never use the old model or Gemini guesses as human-verified labels.
